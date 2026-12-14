import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app.js';
import { seedDatabase } from '../seed/seedData.js';

let mongod: MongoMemoryServer;
const app = createApp();

let guestToken = '';
let staffToken = '';
let managerToken = '';
let adminToken = '';

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await seedDatabase(true);

  const [guestRes, staffRes, managerRes, adminRes] = await Promise.all([
    request(app).post('/api/auth/login').send({ email: 'guest@aurelia.com', password: 'Password123!' }),
    request(app).post('/api/auth/login').send({ email: 'staff@aurelia.com', password: 'Password123!' }),
    request(app).post('/api/auth/login').send({ email: 'manager@aurelia.com', password: 'Password123!' }),
    request(app).post('/api/auth/login').send({ email: 'admin@aurelia.com', password: 'Password123!' }),
  ]);

  guestToken = guestRes.body.token;
  staffToken = staffRes.body.token;
  managerToken = managerRes.body.token;
  adminToken = adminRes.body.token;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

describe('Resort Booking Platform API', () => {
  it('reports healthy database connection', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.dbStatus).toBe('connected');
    expect(res.body.counts.resorts).toBe(3);
  });

  it('enforces RBAC across all 4 dashboard tiers', async () => {
    const gStaff = await request(app)
      .get('/api/staff/overview')
      .set('Authorization', `Bearer ${guestToken}`);
    expect(gStaff.status).toBe(403);

    const sMgr = await request(app)
      .get('/api/manager/analytics')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(sMgr.status).toBe(403);

    const mAdm = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(mAdm.status).toBe(403);

    const adm = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adm.status).toBe(200);
    expect(adm.body.resorts.length).toBeGreaterThanOrEqual(3);
  });

  it('prevents double-booking when room inventory for date window is exhausted', async () => {
    const resortsRes = await request(app).get('/api/resorts');
    const maldives = resortsRes.body.resorts.find((r: { slug: string }) => r.slug === 'aurelia-coral-cove');
    expect(maldives).toBeDefined();

    const detailRes = await request(app).get(`/api/resorts/${maldives.slug}`);
    // Two-Bedroom Ocean Residence has exactly 1 room unit (Room 301)
    const residence = detailRes.body.roomTypes.find(
      (rt: { name: string }) => rt.name === 'Two-Bedroom Ocean Residence'
    );
    expect(residence).toBeDefined();

    const firstBooking = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        resortId: maldives._id,
        roomTypeId: residence._id,
        checkIn: '2027-03-10',
        checkOut: '2027-03-14',
        guestsCount: 4,
        addOnCodes: ['SPA_RITUAL'],
      });
    expect(firstBooking.status).toBe(201);
    expect(firstBooking.body.booking.nights).toBe(4);
    expect(firstBooking.body.booking.addOns).toHaveLength(1);

    const overlappingBooking = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        resortId: maldives._id,
        roomTypeId: residence._id,
        checkIn: '2027-03-12',
        checkOut: '2027-03-15',
        guestsCount: 2,
      });
    expect(overlappingBooking.status).toBe(409);

    // Cancelling releases the room for future booking
    const cancelRes = await request(app)
      .post(`/api/bookings/${firstBooking.body.booking._id}/cancel`)
      .set('Authorization', `Bearer ${guestToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe('cancelled');

    const rebookRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        resortId: maldives._id,
        roomTypeId: residence._id,
        checkIn: '2027-03-12',
        checkOut: '2027-03-15',
        guestsCount: 2,
      });
    expect(rebookRes.status).toBe(201);
  });

  it('supports staff check-in/out and housekeeping status transitions', async () => {
    const overview = await request(app)
      .get('/api/staff/overview')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(overview.status).toBe(200);

    const confirmedBooking = overview.body.bookings.find(
      (b: { status: string }) => b.status === 'confirmed'
    );
    expect(confirmedBooking).toBeDefined();

    const checkInRes = await request(app)
      .post(`/api/staff/bookings/${confirmedBooking._id}/check-in`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(checkInRes.status).toBe(200);
    expect(checkInRes.body.booking.status).toBe('checked_in');

    const checkOutRes = await request(app)
      .post(`/api/staff/bookings/${confirmedBooking._id}/check-out`)
      .set('Authorization', `Bearer ${staffToken}`);
    expect(checkOutRes.status).toBe(200);
    expect(checkOutRes.body.booking.status).toBe('checked_out');
  });

  it('computes manager analytics KPIs and creates seasonal pricing rules', async () => {
    const analyticsRes = await request(app)
      .get('/api/manager/analytics')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.analytics.kpis.totalRevenue).toBeGreaterThan(0);
    expect(analyticsRes.body.analytics.kpis.totalRooms).toBeGreaterThan(0);

    const ruleRes = await request(app)
      .post('/api/manager/pricing-rules')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        resortId: analyticsRes.body.activeResortId,
        title: 'Spring Gala Weekend',
        startDate: '2027-04-01',
        endDate: '2027-04-10',
        multiplier: 1.3,
        fixedAdjustment: 50,
      });
    expect(ruleRes.status).toBe(201);
    expect(ruleRes.body.pricingRule.multiplier).toBe(1.3);
  });

  it('allows admin to onboard a new resort and inspect audit logs', async () => {
    const createRes = await request(app)
      .post('/api/admin/resorts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Kyoto Bamboo Sanctuary',
        location: 'Arashiyama, Kyoto',
        country: 'Japan',
        tagline: 'Private onsen ryokan surrounded by centuries-old cedar groves.',
        description: 'Serene minimalist suites featuring private hinoki soaking tubs and kaiseki dining.',
      });
    expect(createRes.status).toBe(201);

    const adminRes = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.auditLogs.some((l: { action: string }) => l.action === 'RESORT_ONBOARDED')).toBe(
      true
    );
  });
});
