import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app.js';
import { seedDatabase } from '../seed/seedData.js';
import { Room } from '../models/Room.js';
import { Resort } from '../models/Resort.js';
import { RoomType } from '../models/RoomType.js';
import { Booking } from '../models/Booking.js';
import { ServiceRequest } from '../models/ServiceRequest.js';
import { AuditLog } from '../models/AuditLog.js';
import { env } from '../config/env.js';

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

  it('lets guests manage only their own active resort favorites', async () => {
    const firstResort = await Resort.findOne({ status: 'active' }).lean();
    if (!firstResort) throw new Error('Expected an active resort for favorites tests.');
    const secondResort = await Resort.findOne({
      status: 'active',
      _id: { $ne: firstResort._id },
    }).lean();
    if (!secondResort) throw new Error('Expected two active resorts for favorites tests.');

    const firstGuest = await request(app).post('/api/auth/register').send({
      fullName: 'Favorite Guest One',
      email: 'favorite-one@example.com',
      password: 'Password123!',
    });
    const secondGuest = await request(app).post('/api/auth/register').send({
      fullName: 'Favorite Guest Two',
      email: 'favorite-two@example.com',
      password: 'Password123!',
    });
    const firstToken = firstGuest.body.token as string;
    const secondToken = secondGuest.body.token as string;

    const initial = await request(app)
      .get('/api/guest/favorites')
      .set('Authorization', `Bearer ${firstToken}`);
    expect(initial.status).toBe(200);
    expect(initial.body.favorites).toEqual([]);

    const saved = await request(app)
      .put(`/api/guest/favorites/${firstResort._id}`)
      .set('Authorization', `Bearer ${firstToken}`);
    expect(saved.status).toBe(200);
    expect(saved.body.favorites.map((resort: { _id: string }) => resort._id)).toContain(
      firstResort._id.toString()
    );

    const duplicateSave = await request(app)
      .put(`/api/guest/favorites/${firstResort._id}`)
      .set('Authorization', `Bearer ${firstToken}`);
    expect(duplicateSave.status).toBe(200);
    expect(duplicateSave.body.favorites).toHaveLength(1);

    const otherGuestFavorites = await request(app)
      .get('/api/guest/favorites')
      .set('Authorization', `Bearer ${secondToken}`);
    expect(otherGuestFavorites.status).toBe(200);
    expect(otherGuestFavorites.body.favorites).toEqual([]);

    const invalidId = await request(app)
      .put('/api/guest/favorites/not-an-object-id')
      .set('Authorization', `Bearer ${firstToken}`);
    expect(invalidId.status).toBe(400);

    const missingResort = await request(app)
      .put('/api/guest/favorites/507f1f77bcf86cd799439011')
      .set('Authorization', `Bearer ${firstToken}`);
    expect(missingResort.status).toBe(404);

    const forbidden = await request(app)
      .get('/api/guest/favorites')
      .set('Authorization', `Bearer ${staffToken}`);
    expect(forbidden.status).toBe(403);

    const unauthenticated = await request(app).get('/api/guest/favorites');
    expect(unauthenticated.status).toBe(401);

    const removed = await request(app)
      .delete(`/api/guest/favorites/${firstResort._id}`)
      .set('Authorization', `Bearer ${firstToken}`);
    expect(removed.status).toBe(200);
    expect(removed.body.favorites).toEqual([]);
  });

  it('returns service request tracking fields only to the owning guest', async () => {
    const guestRequests = await request(app)
      .get('/api/guest-services')
      .set('Authorization', `Bearer ${guestToken}`);

    expect(guestRequests.status).toBe(200);
    expect(guestRequests.body.requests.length).toBeGreaterThan(0);
    expect(guestRequests.body.requests[0]).toMatchObject({
      category: expect.any(String),
      priority: expect.any(String),
      status: expect.any(String),
      createdAt: expect.any(String),
      bookingId: { bookingCode: expect.any(String) },
    });

    const otherGuest = await request(app).post('/api/auth/register').send({
      fullName: 'Service Request Guest',
      email: 'service-request-guest@example.com',
      password: 'Password123!',
    });
    const otherGuestRequests = await request(app)
      .get('/api/guest-services')
      .set('Authorization', `Bearer ${otherGuest.body.token}`);

    expect(otherGuestRequests.status).toBe(200);
    expect(otherGuestRequests.body.requests).toEqual([]);
  });

  it('updates only the authenticated guest profile fields', async () => {
    const firstGuest = await request(app).post('/api/auth/register').send({
      fullName: 'Profile Guest One',
      email: 'profile-one@example.com',
      password: 'Password123!',
    });
    const secondGuest = await request(app).post('/api/auth/register').send({
      fullName: 'Profile Guest Two',
      email: 'profile-two@example.com',
      password: 'Password123!',
    });
    const firstToken = firstGuest.body.token as string;
    const secondToken = secondGuest.body.token as string;

    const update = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${firstToken}`)
      .send({ fullName: 'Updated Profile Guest', phone: '+1 415 555 0192' });

    expect(update.status).toBe(200);
    expect(update.body.user).toMatchObject({
      id: firstGuest.body.user.id,
      fullName: 'Updated Profile Guest',
      phone: '+1 415 555 0192',
      role: 'guest',
      assignedResortId: null,
    });

    const savedProfile = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${firstToken}`);
    expect(savedProfile.body.user).toMatchObject({
      fullName: 'Updated Profile Guest',
      phone: '+1 415 555 0192',
    });

    const crossAccountUpdate = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${firstToken}`)
      .send({
        fullName: 'Attempted Cross Account Update',
        phone: '',
        userId: secondGuest.body.user.id,
        role: 'admin',
        password: 'ChangedPassword123!',
        assignedResortId: '507f1f77bcf86cd799439011',
      });
    expect(crossAccountUpdate.status).toBe(400);

      const firstProfileAfterRejectedUpdate = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${firstToken}`);
      expect(firstProfileAfterRejectedUpdate.body.user).toMatchObject({
        fullName: 'Updated Profile Guest',
        phone: '+1 415 555 0192',
        role: 'guest',
        assignedResortId: null,
      });

      const originalPasswordLogin = await request(app).post('/api/auth/login').send({
        email: 'profile-one@example.com',
        password: 'Password123!',
      });
      expect(originalPasswordLogin.status).toBe(200);

    const secondProfile = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${secondToken}`);
    expect(secondProfile.body.user).toMatchObject({
      fullName: 'Profile Guest Two',
      role: 'guest',
      assignedResortId: null,
    });

    const invalidName = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${firstToken}`)
      .send({ fullName: ' ', phone: 'x'.repeat(31) });
    expect(invalidName.status).toBe(400);
  });

  it('requires an authenticated guest to update a profile', async () => {
    const unauthenticated = await request(app)
      .patch('/api/auth/me')
      .send({ fullName: 'Updated Staff', phone: '' });
    expect(unauthenticated.status).toBe(401);

    const staffUpdate = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ fullName: 'Updated Staff', phone: '' });
    expect(staffUpdate.status).toBe(403);
  });

  it('lets guests edit special requests only on their own active reservations', async () => {
    const { Booking } = await import('../models/Booking.js');
    const confirmedBooking = await Booking.findOne({ bookingCode: 'AUR-77102B' });
    const checkedInBooking = await Booking.findOne({ bookingCode: 'AUR-90421A' });
    const checkedOutBooking = await Booking.findOne({ bookingCode: 'AUR-31984D' });
    if (!confirmedBooking || !checkedInBooking || !checkedOutBooking) {
      throw new Error('Expected seeded reservations for special-request tests.');
    }

    const originals = [
      {
        booking: confirmedBooking,
        status: confirmedBooking.status,
        specialRequests: confirmedBooking.specialRequests,
      },
      {
        booking: checkedInBooking,
        status: checkedInBooking.status,
        specialRequests: checkedInBooking.specialRequests,
      },
    ];

    try {
      const confirmedUpdate = await request(app)
        .patch(`/api/bookings/${confirmedBooking._id}`)
        .set('Authorization', `Bearer ${guestToken}`)
        .send({ specialRequests: 'Please prepare a quiet room.' });
      expect(confirmedUpdate.status).toBe(200);
      expect(confirmedUpdate.body.booking.specialRequests).toBe('Please prepare a quiet room.');
      expect((await Booking.findById(confirmedBooking._id))?.specialRequests).toBe(
        'Please prepare a quiet room.'
      );

      const checkedInUpdate = await request(app)
        .patch(`/api/bookings/${checkedInBooking._id}`)
        .set('Authorization', `Bearer ${guestToken}`)
        .send({ specialRequests: 'Please bring an extra blanket.' });
      expect(checkedInUpdate.status).toBe(200);
      expect(checkedInUpdate.body.booking.specialRequests).toBe('Please bring an extra blanket.');

      const otherGuest = await request(app).post('/api/auth/register').send({
        fullName: 'Reservation Guest',
        email: 'reservation-editor@example.com',
        password: 'Password123!',
      });
      const otherGuestUpdate = await request(app)
        .patch(`/api/bookings/${confirmedBooking._id}`)
        .set('Authorization', `Bearer ${otherGuest.body.token}`)
        .send({ specialRequests: 'Not my reservation.' });
      expect(otherGuestUpdate.status).toBe(403);

      const staffUpdate = await request(app)
        .patch(`/api/bookings/${confirmedBooking._id}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ specialRequests: 'Staff cannot edit guest notes.' });
      expect(staffUpdate.status).toBe(403);

      const extraFields = await request(app)
        .patch(`/api/bookings/${confirmedBooking._id}`)
        .set('Authorization', `Bearer ${guestToken}`)
        .send({ specialRequests: 'Only notes are editable.', status: 'cancelled' });
      expect(extraFields.status).toBe(400);

      const tooLong = await request(app)
        .patch(`/api/bookings/${confirmedBooking._id}`)
        .set('Authorization', `Bearer ${guestToken}`)
        .send({ specialRequests: 'x'.repeat(501) });
      expect(tooLong.status).toBe(400);

      await Booking.updateOne({ _id: confirmedBooking._id }, { $set: { status: 'cancelled' } });
      const cancelledUpdate = await request(app)
        .patch(`/api/bookings/${confirmedBooking._id}`)
        .set('Authorization', `Bearer ${guestToken}`)
        .send({ specialRequests: 'Cancelled reservations cannot be edited.' });
      expect(cancelledUpdate.status).toBe(400);

      const checkedOutUpdate = await request(app)
        .patch(`/api/bookings/${checkedOutBooking._id}`)
        .set('Authorization', `Bearer ${guestToken}`)
        .send({ specialRequests: 'Completed reservations cannot be edited.' });
      expect(checkedOutUpdate.status).toBe(400);

      const unauthenticatedUpdate = await request(app)
        .patch(`/api/bookings/${confirmedBooking._id}`)
        .send({ specialRequests: 'Authentication is required.' });
      expect(unauthenticatedUpdate.status).toBe(401);
    } finally {
      await Promise.all(
        originals.map(({ booking, status, specialRequests }) =>
          Booking.updateOne(
            { _id: booking._id },
            { $set: { status, specialRequests: specialRequests || '' } }
          )
        )
      );
    }
  });

  it('returns live platform data required by the admin overview', async () => {
    const response = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
    expect(response.body.users.length).toBe(response.body.system.collections.users);
    expect(response.body.resorts.length).toBe(response.body.system.collections.resorts);
    expect(response.body.globalAnalytics.kpis.totalBookings).toBe(
      response.body.system.collections.bookings
    );
    expect(response.body.auditLogs).toEqual(expect.any(Array));
    expect(response.body.auditLogs[0]).toHaveProperty('createdAt');
  });

  it('paginates and filters admin users with validated parameters and admin authorization', async () => {
    const { User } = await import('../models/User.js');
    const emailPrefix = `pagination-${Date.now()}`;
    await User.insertMany(Array.from({ length: 11 }, (_, index) => ({
      fullName: `Pagination User ${index}`,
      email: `${emailPrefix}-${index}@example.com`,
      passwordHash: 'unused',
      role: index === 0 ? 'guest' : 'manager',
      isActive: index === 0,
    })));

    try {
      const firstPage = await request(app)
        .get('/api/admin/users')
        .query({ search: emailPrefix.toUpperCase(), page: 1, pageSize: 10 })
        .set('Authorization', `Bearer ${adminToken}`);
      expect(firstPage.status).toBe(200);
      expect(firstPage.body.users).toHaveLength(10);
      expect(firstPage.body.pagination).toEqual({ page: 1, pageSize: 10, totalUsers: 11, totalPages: 2 });

      const secondPage = await request(app)
        .get('/api/admin/users')
        .query({ search: emailPrefix.toUpperCase(), page: 2, pageSize: 10 })
        .set('Authorization', `Bearer ${adminToken}`);
      expect(secondPage.status).toBe(200);
      expect(secondPage.body.users).toHaveLength(1);
      expect(firstPage.body.users.some((user: { _id: string }) => user._id === secondPage.body.users[0]._id)).toBe(false);

      const filtered = await request(app)
        .get('/api/admin/users')
        .query({ search: emailPrefix, role: 'manager', status: 'suspended' })
        .set('Authorization', `Bearer ${adminToken}`);
      expect(filtered.status).toBe(200);
      expect(filtered.body.pagination.totalUsers).toBe(10);
      expect(filtered.body.users.every((user: { role: string; isActive: boolean }) => user.role === 'manager' && !user.isActive)).toBe(true);

      for (const query of ['page=0', 'page=not-a-number', 'pageSize=50', 'pageSize=10&role=invalid']) {
        const invalid = await request(app)
          .get(`/api/admin/users?${query}`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(invalid.status).toBe(400);
      }

      const nonAdmin = await request(app)
        .get('/api/admin/users')
        .set('Authorization', `Bearer ${managerToken}`);
      expect(nonAdmin.status).toBe(403);
    } finally {
      await User.deleteMany({ email: new RegExp(`^${emailPrefix}`) });
    }
  });

  describe('Admin dashboard analytics', () => {
    it('returns daily booking, registration, and resort creation counts for each supported range', async () => {
      const { Booking } = await import('../models/Booking.js');
      const { User } = await import('../models/User.js');
      const { Resort } = await import('../models/Resort.js');

      for (const days of [7, 30, 90]) {
        const response = await request(app)
          .get(`/api/admin/analytics?days=${days}`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(response.status).toBe(200);
        expect(response.body.days).toBe(days);
        expect(response.body.trends).toHaveLength(days);
        expect(response.body.trends[0].date).toBe(response.body.startDate);
        expect(response.body.trends.at(-1).date).toBe(response.body.endDate);
        response.body.trends.forEach((point: { date: string; bookings: number; userRegistrations: number; resortCreations: number }, index: number) => {
          expect(point.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          expect(point.bookings).toBeGreaterThanOrEqual(0);
          expect(point.userRegistrations).toBeGreaterThanOrEqual(0);
          expect(point.resortCreations).toBeGreaterThanOrEqual(0);
          if (index > 0) expect(point.date > response.body.trends[index - 1].date).toBe(true);
        });

        if (days === 7) {
          const endExclusive = new Date();
          endExclusive.setUTCHours(0, 0, 0, 0);
          endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
          const startInclusive = new Date(endExclusive);
          startInclusive.setUTCDate(startInclusive.getUTCDate() - days);
          const query = { createdAt: { $gte: startInclusive, $lt: endExclusive } };
          const [bookingCount, userCount, resortCount] = await Promise.all([
            Booking.countDocuments(query),
            User.countDocuments(query),
            Resort.countDocuments(query),
          ]);
          expect(response.body.trends.reduce((sum: number, point: { bookings: number }) => sum + point.bookings, 0)).toBe(bookingCount);
          expect(response.body.trends.reduce((sum: number, point: { userRegistrations: number }) => sum + point.userRegistrations, 0)).toBe(userCount);
          expect(response.body.trends.reduce((sum: number, point: { resortCreations: number }) => sum + point.resortCreations, 0)).toBe(resortCount);
        }
      }
    });

    it('rejects unsupported ranges and non-admin access', async () => {
      const invalidRange = await request(app)
        .get('/api/admin/analytics?days=14')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(invalidRange.status).toBe(400);

      const unauthorized = await request(app)
        .get('/api/admin/analytics?days=7')
        .set('Authorization', `Bearer ${managerToken}`);
      expect(unauthorized.status).toBe(403);
    });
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

  describe('Staff Check-in/out Validation', () => {
    beforeEach(async () => {
      // Reset bookings to seed state before each test
      await Booking.deleteMany({});
      const resorts = await Resort.find({}).lean();
      const maldivesResort = resorts.find((r) => r.slug === 'aurelia-coral-cove');
      const zermattResort = resorts.find((r) => r.slug === 'alpenhaus-solitude-sanctuary');
      const amalfiResort = resorts.find((r) => r.slug === 'vela-vista-cliffside');

      const roomTypes = await mongoose.model('RoomType').find({}).lean();
      const malVilla = roomTypes.find((rt) => rt.name === 'Lagoon Overwater Villa');
      const malCabana = roomTypes.find((rt) => rt.name === 'Beachfront Horizon Cabana');
      const zerSuite = roomTypes.find((rt) => rt.name === 'Matterhorn Panorama Suite');
      const amaSuite = roomTypes.find((rt) => rt.name === 'Tyrrhenian Terrace Suite');

      const rooms = await Room.find({}).lean();
      const malVilla101 = rooms.find((r) => r.roomNumber === '101');
      const malCabana201 = rooms.find((r) => r.roomNumber === '201');
      const zerSuite401 = rooms.find((r) => r.roomNumber === '401');
      const amaSuite601 = rooms.find((r) => r.roomNumber === '601');

      const users = await mongoose.model('User').find({}).lean();
      const guestUser = users.find((u) => u.email === 'guest@aurelia.com');

      const now = new Date();
      const addDays = (base: Date, days: number) => new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + days, 12, 0, 0));

      await Booking.insertMany([
        {
          bookingCode: 'AUR-90421A',
          resortId: maldivesResort._id,
          roomTypeId: malVilla._id,
          roomId: malVilla101._id,
          guestId: guestUser._id,
          checkIn: addDays(now, -1),
          checkOut: addDays(now, 3),
          guestsCount: 2,
          nights: 4,
          addOns: [{ code: 'SPA_RITUAL', name: 'Couples Coastal Spa Ritual', price: 180, quantity: 1 }],
          pricingBreakdown: { baseNightlyRate: 890, adjustedNightlyRate: 1068, nights: 4, roomSubtotal: 4272, addOnsTotal: 180, taxes: 534.24, totalAmount: 4986.24, appliedRuleTitles: ['Festive Season Peak Premium'] },
          status: 'checked_in',
          paymentStatus: 'paid',
          specialRequests: 'Hypoallergenic pillows and evening sunset champagne.',
          checkedInAt: addDays(now, -1),
        },
        {
          bookingCode: 'AUR-77102B',
          resortId: maldivesResort._id,
          roomTypeId: malCabana._id,
          roomId: malCabana201._id,
          guestId: guestUser._id,
          checkIn: addDays(now, 0),
          checkOut: addDays(now, 4),
          guestsCount: 2,
          nights: 4,
          addOns: [{ code: 'AIRPORT_TRANSFER', name: 'Private Chauffeur Airport Transfer', price: 95, quantity: 1 }],
          pricingBreakdown: { baseNightlyRate: 620, adjustedNightlyRate: 744, nights: 4, roomSubtotal: 2976, addOnsTotal: 95, taxes: 368.52, totalAmount: 3439.52, appliedRuleTitles: ['Festive Season Peak Premium'] },
          status: 'confirmed',
          paymentStatus: 'paid',
          specialRequests: 'Arriving via afternoon seaplane transfer.',
        },
        {
          bookingCode: 'AUR-31984E',
          resortId: maldivesResort._id,
          roomTypeId: malVilla._id,
          roomId: malVilla101._id,
          guestId: guestUser._id,
          checkIn: addDays(now, -10),
          checkOut: addDays(now, -7),
          guestsCount: 2,
          nights: 3,
          addOns: [],
          pricingBreakdown: { baseNightlyRate: 890, adjustedNightlyRate: 1068, nights: 3, roomSubtotal: 3204, addOnsTotal: 0, taxes: 384.48, totalAmount: 3588.48, appliedRuleTitles: ['Festive Season Peak Premium'] },
          status: 'checked_out',
          paymentStatus: 'paid',
          checkedInAt: addDays(now, -10),
          checkedOutAt: addDays(now, -7),
        },
        {
          bookingCode: 'AUR-55210C',
          resortId: zermattResort._id,
          roomTypeId: zerSuite._id,
          roomId: zerSuite401._id,
          guestId: guestUser._id,
          checkIn: addDays(now, -2),
          checkOut: addDays(now, 2),
          guestsCount: 2,
          nights: 4,
          addOns: [],
          pricingBreakdown: { baseNightlyRate: 740, adjustedNightlyRate: 886, nights: 4, roomSubtotal: 3544, addOnsTotal: 0, taxes: 425.28, totalAmount: 3969.28, appliedRuleTitles: ['Alpine Powder Weekend Uplift'] },
          status: 'checked_in',
          paymentStatus: 'paid',
          checkedInAt: addDays(now, -2),
        },
        {
          bookingCode: 'AUR-55210D',
          resortId: zermattResort._id,
          roomTypeId: zerSuite._id,
          roomId: zerSuite401._id,
          guestId: guestUser._id,
          checkIn: addDays(now, 1),
          checkOut: addDays(now, 5),
          guestsCount: 2,
          nights: 4,
          addOns: [],
          pricingBreakdown: { baseNightlyRate: 740, adjustedNightlyRate: 886, nights: 4, roomSubtotal: 3544, addOnsTotal: 0, taxes: 425.28, totalAmount: 3969.28, appliedRuleTitles: ['Alpine Powder Weekend Uplift'] },
          status: 'confirmed',
          paymentStatus: 'paid',
        },
        {
          bookingCode: 'AUR-31984D',
          resortId: amalfiResort._id,
          roomTypeId: amaSuite._id,
          roomId: amaSuite601._id,
          guestId: guestUser._id,
          checkIn: addDays(now, -10),
          checkOut: addDays(now, -7),
          guestsCount: 2,
          nights: 3,
          addOns: [{ code: 'SUNSET_DINING', name: 'Private Beachfront Sunset Tasting', price: 150, quantity: 1 }],
          pricingBreakdown: { baseNightlyRate: 780, adjustedNightlyRate: 780, nights: 3, roomSubtotal: 2340, addOnsTotal: 150, taxes: 298.8, totalAmount: 2788.8, appliedRuleTitles: [] },
          status: 'checked_out',
          paymentStatus: 'paid',
          checkedInAt: addDays(now, -10),
          checkedOutAt: addDays(now, -7),
        },
      ]);
    });

    describe('Staff notifications', () => {
      const read = (token: string, key: string, resortId?: string) =>
        request(app).patch('/api/staff/notifications/read').query({ resortId })
          .set('Authorization', `Bearer ${token}`).send({ key });
      const overview = (token: string, resortId: string) =>
        request(app).get('/api/staff/overview').query({ resortId, roomStatus: 'available', ticketStatus: 'resolved' })
          .set('Authorization', `Bearer ${token}`).expect(200);

      it('persists read status only for the authenticated user', async () => {
        const booking = await Booking.findOne({ bookingCode: 'AUR-77102B' }).orFail();
        const resort = String(booking.resortId);
        const key = `arrival:${booking.id}:${booking.checkIn.getTime()}`;
        await read(staffToken, key).expect(200);
        await read(staffToken, key).expect(200);
        for (const token of [staffToken, adminToken]) {
          const { body } = await overview(token, resort);
          expect(body.notifications).toContainEqual(expect.objectContaining({ key, read: token === staffToken }));
        }
      });

      it('includes overdue stays, urgent tickets and pending rooms independently of filters', async () => {
        const stay = await Booking.findOne({ bookingCode: 'AUR-90421A' }).orFail();
        await stay.updateOne({ checkOut: new Date(Date.now() - 86400000) });
        const room = await Room.findById(stay.roomId).orFail();
        const ticket = await ServiceRequest.create({
          resortId: stay.resortId, reportedBy: stay.guestId, title: 'Test leak', priority: 'urgent',
        });
        try {
          await room.updateOne({ housekeepingStatus: 'dirty' });
          const { body } = await overview(staffToken, String(stay.resortId));
          for (const prefix of [`checkout:${stay.id}`, `urgent:${ticket.id}`, `cleaning:${room.id}`]) {
            expect(body.notifications).toContainEqual(expect.objectContaining({
              key: expect.stringContaining(prefix), read: false,
            }));
          }
        } finally {
          await ticket.deleteOne();
          await room.updateOne({ housekeepingStatus: room.housekeepingStatus });
        }
      });

      it('rejects guest access and cross-resort reads even without a resort parameter', async () => {
        const other = await Resort.findOne({ slug: 'alpenhaus-solitude-sanctuary' }).orFail();
        const booking = await Booking.findOne({ resortId: other._id, status: 'confirmed' }).orFail();
        const key = `arrival:${booking.id}:${booking.checkIn.getTime()}`;
        await read(guestToken, key).expect(403);
        await read(staffToken, key, other.id).expect(403);
        await read(staffToken, key).expect(404);
      });
    });

    describe('Daily operations CSV', () => {
      const url = '/api/staff/daily-operations.csv';
      const date = '2020-04-01';
      it('exports only safe daily totals and counts a stay through midnight', async () => {
        const stay = await Booking.findOne({ bookingCode: 'AUR-90421A' }).orFail();
        const start = new Date(date);
        const end = new Date('2020-04-02');
        await Booking.updateOne({ _id: stay._id }, {
          checkIn: start, checkedInAt: start, checkOut: end, checkedOutAt: end, status: 'checked_out',
        });
        await Booking.updateMany({ resortId: { $ne: stay.resortId } }, { checkIn: start });
        const total = await Room.countDocuments({ resortId: stay.resortId, isActive: true });
        const response = await request(app).get(url).query({ date })
          .set('Authorization', `Bearer ${staffToken}`).expect(200);
        expect(response.headers['content-disposition']).toContain('daily-operations-2020-04-01.csv');
        expect(response.text.trim().split('\r\n')).toEqual([
          'Date (UTC),Arrivals,Departures,Check-ins,Checkouts,Active rooms,Occupied rooms,Occupancy (%),Tickets created,Open,In progress,Resolved',
          `${date},1,0,1,0,${total},1,${Math.round(100 / total)},0,0,0,0`,
        ]);
      });

      it('denies guests, missing authentication, other resorts and formula input', async () => {
        const other = await Resort.findOne({ slug: 'alpenhaus-solitude-sanctuary' }).orFail();
        await request(app).get(url).query({ date }).expect(401);
        await request(app).get(url).query({ date }).set('Authorization', `Bearer ${guestToken}`).expect(403);
        await request(app).get(url).query({ date, resortId: other.id })
          .set('Authorization', `Bearer ${staffToken}`).expect(403);
        await request(app).get(url).query({ date: '=SUM(1,2)' })
          .set('Authorization', `Bearer ${staffToken}`).expect(400);
      });
    });

    const requestLate = (id: string, requestedCheckoutTime = '15:30') =>
      request(app).patch(`/api/bookings/${id}`).set('Authorization', `Bearer ${guestToken}`)
        .send({ requestedCheckoutTime });
    const decideLate = (id: string, decision = 'approved', token = staffToken) =>
      request(app).patch(`/api/staff/bookings/${id}/late-checkout`)
        .set('Authorization', `Bearer ${token}`).send({ decision });

    it('changes only the scheduled checkout time on approval and keeps the stay active', async () => {
      const stay = await Booking.findOne({ bookingCode: 'AUR-90421A' }).orFail();
      await requestLate(stay.id, '12:00').expect(400);
      await requestLate(stay.id, '25:00').expect(400);
      await requestLate(stay.id).expect(200);
      expect((await Booking.findById(stay.id))?.checkOut).toEqual(stay.checkOut);
      const res = await decideLate(stay.id).expect(200);
      expect(res.body.booking).toMatchObject({
        status: 'checked_in', lateCheckoutStatus: 'approved',
        checkOut: stay.checkOut.toISOString().slice(0, 11) + '15:30:00.000Z',
      });
      await decideLate(stay.id, 'rejected').expect(409);
      expect((await Booking.findById(stay.id))?.checkedOutAt).toBeNull();
    });

    it('blocks same-room conflicts and preserves checkout on rejection', async () => {
      const stay = await Booking.findOne({ bookingCode: 'AUR-90421A' }).orFail();
      await requestLate(stay.id).expect(200);
      await Booking.updateOne({ bookingCode: 'AUR-77102B' }, { roomId: stay.roomId, checkIn: stay.checkOut });
      await decideLate(stay.id).expect(409);
      const res = await decideLate(stay.id, 'rejected').expect(200);
      expect(res.body.booking).toMatchObject({ lateCheckoutStatus: 'rejected', checkOut: stay.checkOut.toISOString() });
    });

    it('uses approved early arrival times and permits non-overlapping same-day stays', async () => {
      const stay = await Booking.findOne({ bookingCode: 'AUR-90421A' }).orFail();
      await requestLate(stay.id, '13:00').expect(200);
      await Booking.updateOne({ bookingCode: 'AUR-77102B' }, {
        roomId: stay.roomId, checkIn: stay.checkOut, earlyCheckInStatus: 'approved', requestedArrivalTime: '12:30',
      });
      await decideLate(stay.id).expect(409);
      await Booking.updateOne({ bookingCode: 'AUR-77102B' }, { earlyCheckInStatus: 'rejected' });
      await decideLate(stay.id).expect(200);
    });

    it('restricts late checkout decisions to authorized staff and active stays within scope', async () => {
      const own = await Booking.findOne({ bookingCode: 'AUR-90421A' }).orFail();
      const other = await Booking.findOne({ bookingCode: 'AUR-55210C' }).orFail();
      const future = await Booking.findOne({ bookingCode: 'AUR-77102B' }).orFail();
      await requestLate(future.id).expect(409);
      await requestLate(own.id).expect(200);
      await requestLate(other.id).expect(200);
      const res = await request(app).get('/api/staff/overview').set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(res.body.lateCheckouts).toEqual([expect.objectContaining({ _id: own.id, requestedCheckoutTime: '15:30' })]);
      await decideLate(other.id).expect(404);
      await decideLate(other.id, 'rejected').expect(404);
      await decideLate(own.id, 'approved', guestToken).expect(403);
      await Booking.updateOne({ _id: own.id }, { status: 'checked_out' });
      await decideLate(own.id).expect(409);
    });

    const pendingEarly = (bookingCode = 'AUR-77102B') => Booking.findOneAndUpdate(
      { bookingCode }, { requestedArrivalTime: '10:30', earlyCheckInStatus: 'pending' }, { new: true }
    ).orFail();
    const decide = (id: string, decision = 'approved', token = staffToken) =>
      request(app).patch(`/api/staff/bookings/${id}/early-check-in`)
        .set('Authorization', `Bearer ${token}`).send({ decision });

    it('accepts only early times at booking and starts the request pending', async () => {
      const source = await Booking.findOne({ bookingCode: 'AUR-77102B' }).orFail();
      const create = (requestedArrivalTime: string) => request(app).post('/api/bookings')
        .set('Authorization', `Bearer ${guestToken}`).send({
          resortId: source.resortId, roomTypeId: source.roomTypeId, guestsCount: 1,
          checkIn: '2028-05-12', checkOut: '2028-05-14', requestedArrivalTime,
        });
      await create('14:00').expect(400);
      await create('09:65').expect(400);
      const res = await create('10:30').expect(201);
      expect(res.body.booking).toMatchObject({ requestedArrivalTime: '10:30', earlyCheckInStatus: 'pending' });
    });

    it('approves once without checking in or occupying the room', async () => {
      const booking = await pendingEarly();
      const room = await Room.findByIdAndUpdate(booking.roomId, { housekeepingStatus: 'available' }).orFail();
      try {
        const approved = await decide(booking.id).expect(200);
        expect(approved.body.booking).toMatchObject({ status: 'confirmed', earlyCheckInStatus: 'approved' });
        expect((await Booking.findById(booking.id))?.checkedInAt).toBeNull();
        expect((await Room.findById(room.id))?.housekeepingStatus).toBe('available');
        await decide(booking.id, 'rejected').expect(409);
      } finally {
        await Room.updateOne({ _id: room.id }, { housekeepingStatus: room.housekeepingStatus });
      }
    });

    it('blocks approval for a dirty room but allows rejection', async () => {
      const booking = await pendingEarly();
      const room = await Room.findByIdAndUpdate(booking.roomId, { housekeepingStatus: 'dirty' }).orFail();
      try {
        await decide(booking.id).expect(409);
        const rejected = await decide(booking.id, 'rejected').expect(200);
        expect(rejected.body.booking).toMatchObject({ status: 'confirmed', earlyCheckInStatus: 'rejected' });
      } finally {
        await Room.updateOne({ _id: room.id }, { housekeepingStatus: room.housekeepingStatus });
      }
    });

    it('limits early decisions to authorized users and pending confirmed stays at their resort', async () => {
      const own = await pendingEarly();
      const other = await pendingEarly('AUR-55210D');
      const inHouse = await pendingEarly('AUR-90421A');
      const res = await request(app).get('/api/staff/overview').set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(res.body.earlyCheckIns).toEqual([expect.objectContaining({ _id: own.id, requestedArrivalTime: '10:30' })]);
      await decide(own.id, 'approved', guestToken).expect(403);
      await decide(other.id).expect(404);
      await decide(other.id, 'rejected').expect(404);
      await decide(inHouse.id).expect(409);
      await Booking.updateOne({ _id: own.id }, { checkIn: new Date(Date.now() - 86400000) });
      await decide(own.id).expect(409);
    });

    it('persists fulfillment and reopens edited guest requests without fulfilling stale text', async () => {
      const overview = () => request(app).get('/api/staff/overview?search=unrelated')
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      const requests = (await overview()).body.specialRequests;
      expect(requests).toHaveLength(2);
      const item = requests.find((r: { bookingCode: string }) => r.bookingCode === 'AUR-77102B');
      expect(item.guestId.fullName).toBeTruthy();
      expect(item.specialRequestsFulfilled).toBe(false);
      const fulfill = () => request(app).patch(`/api/staff/bookings/${item._id}/fulfill-request`)
        .set('Authorization', `Bearer ${staffToken}`).send({ specialRequests: item.specialRequests });
      await fulfill().expect(200);
      expect((await overview()).body.specialRequests).toContainEqual(
        expect.objectContaining({ _id: item._id, specialRequestsFulfilled: true })
      );
      await fulfill().expect(409);
      await request(app).patch(`/api/bookings/${item._id}`).set('Authorization', `Bearer ${guestToken}`)
        .send({ specialRequests: 'Extra towels' }).expect(200);
      await fulfill().expect(409);
      expect(await Booking.findById(item._id)).toMatchObject({
        specialRequests: 'Extra towels', specialRequestsFulfilled: false,
      });
    });

    it('hides inactive, blank and outside requests and blocks unauthorized fulfillment', async () => {
      const note = { specialRequests: 'Extra pillows' };
      const outside = await Booking.findOneAndUpdate({ bookingCode: 'AUR-55210D' }, note).orFail();
      await Booking.updateOne({ bookingCode: 'AUR-31984E' }, note);
      await Booking.updateOne({ bookingCode: 'AUR-77102B' }, { specialRequests: '  ' });
      const { body } = await request(app).get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(body.specialRequests).toEqual([expect.objectContaining({ bookingCode: 'AUR-90421A' })]);
      await request(app).patch(`/api/staff/bookings/${outside.id}/fulfill-request`)
        .set('Authorization', `Bearer ${staffToken}`).send(note).expect(409);
      const own = body.specialRequests[0];
      await request(app).patch(`/api/staff/bookings/${own._id}/fulfill-request`)
        .set('Authorization', `Bearer ${guestToken}`).send({ specialRequests: own.specialRequests }).expect(403);
      expect(await Booking.countDocuments({ specialRequestsFulfilled: true })).toBe(0);
    });

    it('returns guest contacts for assigned staff in all three booking lists', async () => {
      const { body } = await request(app).get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      for (const list of [body.bookings, body.upcomingArrivals, body.upcomingDepartures]) {
        expect(list.length).toBeGreaterThan(0);
        for (const booking of list) {
          expect(booking.guestId).toMatchObject({ email: 'guest@aurelia.com', phone: '+1 415 555 0192' });
          expect(booking.guestId).not.toHaveProperty('passwordHash');
        }
      }
      expect(body.specialRequests[0].guestId).not.toHaveProperty('phone');
    });

    it('withholds booking contacts from anonymous, guest and unassigned staff sessions', async () => {
      const User = mongoose.model('User');
      const staff = await User.findOne({ email: 'staff@aurelia.com' }).orFail();
      const booking = await Booking.findOne({ bookingCode: 'AUR-77102B' }).orFail();
      const inHouse = await Booking.findOne({ bookingCode: 'AUR-90421A' }).orFail();
      const overview = () => request(app).get('/api/staff/overview');
      const auth = `Bearer ${staffToken}`;
      try {
        await User.updateOne({ _id: staff._id }, { assignedResortId: null });
        const responses = [
          await overview().expect(401),
          await overview().set('Authorization', `Bearer ${guestToken}`).expect(403),
          await overview().query({ resortId: booking.resortId.toString() }).set('Authorization', auth).expect(403),
          await request(app).post(`/api/staff/bookings/${booking.id}/check-in`).set('Authorization', auth).expect(403),
          await request(app).post(`/api/staff/bookings/${inHouse.id}/check-out`).set('Authorization', auth).expect(403),
        ];
        for (const response of responses) {
          expect(response.text).not.toContain('guest@aurelia.com');
          expect(response.text).not.toContain('+1 415 555 0192');
        }
      } finally {
        await User.updateOne({ _id: staff._id }, { assignedResortId: staff.assignedResortId });
      }
    });

    it('provides matching booking details in the queue and both upcoming lists', async () => {
      const { body } = await request(app).get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      for (const booking of [body.upcomingArrivals[0], body.upcomingDepartures[0]]) {
        const queued = body.bookings.find((item: { _id: string }) => item._id === booking._id);
        expect(booking).toMatchObject({
          bookingCode: queued.bookingCode, guestsCount: queued.guestsCount,
          checkIn: queued.checkIn, checkOut: queued.checkOut, status: queued.status,
          guestId: { fullName: queued.guestId.fullName },
          roomId: { roomNumber: queued.roomId.roomNumber },
          roomTypeId: { name: queued.roomTypeId.name },
        });
      }
    });

    it('denies staff requests for booking details at another resort', async () => {
      const other = await Resort.findOne({ slug: 'alpenhaus-solitude-sanctuary' }).orFail();
      await request(app).get('/api/staff/overview').query({ resortId: other.id })
        .set('Authorization', `Bearer ${staffToken}`).expect(403);
    });

    it('lists confirmed resort arrivals nearest first independently of queue filters', async () => {
      const lastDay = new Date();
      lastDay.setUTCDate(lastDay.getUTCDate() + 6);
      lastDay.setUTCHours(23, 59, 59, 999);
      await Booking.updateOne({ bookingCode: 'AUR-90421A' }, { status: 'confirmed', checkIn: lastDay });
      await Booking.updateOne({ bookingCode: 'AUR-31984E' }, { status: 'cancelled', checkIn: lastDay });
      const res = await request(app).get('/api/staff/overview?view=in-house')
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(res.body.upcomingArrivals).toEqual([
        expect.objectContaining({
          bookingCode: 'AUR-77102B', status: 'confirmed',
          guestId: expect.objectContaining({ fullName: expect.any(String) }),
          roomId: expect.objectContaining({ roomNumber: expect.any(String) }),
        }),
        expect.objectContaining({ bookingCode: 'AUR-90421A', checkIn: lastDay.toISOString() }),
      ]);
      expect(res.body.operations.expectedArrivals).toBe(1);
    });

    it('excludes past arrivals and midnight immediately after the seven-day window', async () => {
      const boundary = new Date();
      boundary.setUTCHours(0, 0, 0, 0);
      boundary.setUTCDate(boundary.getUTCDate() + 7);
      await Booking.updateOne({ bookingCode: 'AUR-77102B' }, { checkIn: boundary });
      await Booking.updateOne({ bookingCode: 'AUR-90421A' }, { status: 'confirmed' });
      const res = await request(app).get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(res.body.upcomingArrivals).toEqual([]);
      expect(res.body.operations.expectedArrivals).toBe(0);
    });

    it('lists only in-house resort departures by checkout date regardless of queue filters', async () => {
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      const lastDay = new Date(today);
      lastDay.setUTCDate(lastDay.getUTCDate() + 6);
      lastDay.setUTCHours(23, 59, 59, 999);
      await Booking.updateOne({ bookingCode: 'AUR-90421A' }, { checkOut: today });
      await Booking.updateOne({ bookingCode: 'AUR-31984E' }, {
        status: 'checked_in', checkedOutAt: null, checkOut: lastDay,
      });
      const res = await request(app).get('/api/staff/overview?view=arrivals')
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(res.body.upcomingDepartures).toEqual([
        expect.objectContaining({
          bookingCode: 'AUR-90421A', status: 'checked_in', checkOut: today.toISOString(),
          guestId: expect.objectContaining({ fullName: expect.any(String) }),
          roomId: expect.objectContaining({ roomNumber: '101' }),
        }),
        expect.objectContaining({ bookingCode: 'AUR-31984E', checkOut: lastDay.toISOString() }),
      ]);
      expect(res.body.operations.expectedDepartures).toBe(1);
    });

    it('keeps past active stays in checkout alerts independently of filters and excludes other resorts and inactive bookings', async () => {
      const yesterday = new Date(Date.now() - 86400000);
      yesterday.setUTCHours(9, 0, 0, 0);
      const stay = await Booking.findOneAndUpdate({ bookingCode: 'AUR-90421A' }, {
        checkOut: yesterday, lateCheckoutStatus: 'pending', requestedCheckoutTime: '16:00',
      }).orFail();
      await Booking.updateOne({ bookingCode: 'AUR-55210C' }, { checkOut: yesterday });
      await Booking.updateOne({ bookingCode: 'AUR-77102B' }, { status: 'cancelled', checkOut: yesterday });
      const res = await request(app).get('/api/staff/overview?view=arrivals')
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(res.body.checkoutDeadlines).toEqual([{
        _id: stay.id, guestName: expect.any(String), roomNumber: '101',
        due: yesterday.toISOString().slice(0, 11) + '12:00:00.000Z',
      }]);
      expect(res.body.upcomingDepartures).toEqual([]);
      expect((await Booking.findById(stay.id))?.status).toBe('checked_in');
    });

    it('uses the approved departure hour instead of standard checkout for active stays', async () => {
      const today = new Date();
      today.setUTCHours(15, 30, 0, 0);
      await Booking.updateOne({ bookingCode: 'AUR-90421A' }, {
        checkOut: today, lateCheckoutStatus: 'approved', requestedCheckoutTime: '15:30',
      });
      const res = await request(app).get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(res.body.checkoutDeadlines).toEqual([expect.objectContaining({ due: today.toISOString() })]);
    });

    it('excludes overdue, completed and out-of-window departures', async () => {
      const boundary = new Date();
      boundary.setUTCHours(0, 0, 0, 0);
      boundary.setUTCDate(boundary.getUTCDate() + 7);
      await Booking.updateOne({ bookingCode: 'AUR-90421A' }, { checkOut: boundary });
      await Booking.updateOne({ bookingCode: 'AUR-31984E' }, { status: 'checked_in', checkedOutAt: null });
      await Booking.updateOne({ bookingCode: 'AUR-77102B' }, { status: 'checked_out', checkedOutAt: new Date() });
      const res = await request(app).get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(res.body.upcomingDepartures).toEqual([]);
      expect(res.body.operations.expectedDepartures).toBe(0);
    });

    it('keeps today’s resort totals independent of booking and ticket filters', async () => {
      const today = new Date();
      await Booking.updateOne({ bookingCode: 'AUR-90421A' }, { checkOut: today });
      await Booking.updateOne({ bookingCode: 'AUR-55210D' }, { checkIn: today });
      const overview = () => request(app).get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      const all = await overview().expect(200);
      const filtered = await overview().query({ search: 'missing-code', ticketStatus: 'resolved' }).expect(200);
      expect(filtered.body.bookings).toHaveLength(0);
      expect(filtered.body.operations).toEqual({
        expectedArrivals: 1, expectedDepartures: 1, checkIns: 0, checkouts: 0,
        pendingTickets: all.body.tickets.filter((ticket: { status: string }) => ticket.status !== 'resolved').length,
      });
    });

    it('counts both completed events for a same-day stay by actual timestamps', async () => {
      const today = new Date();
      await Booking.updateOne({ bookingCode: 'AUR-77102B' }, {
        status: 'checked_out', checkedInAt: today, checkedOutAt: today,
      });
      const res = await request(app).get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(res.body.operations).toMatchObject({
        expectedArrivals: 0, expectedDepartures: 0, checkIns: 1, checkouts: 1,
      });
    });

    it('prevents check-in of already checked-in booking', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const checkedInBooking = overview.body.bookings.find(
        (b: { status: string }) => b.status === 'checked_in'
      );
      expect(checkedInBooking).toBeDefined();

      const res = await request(app)
        .post(`/api/staff/bookings/${checkedInBooking._id}/check-in`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Cannot check in a booking in "checked_in" status');
    });

    it('prevents check-in of checked-out booking', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const checkedOutBooking = overview.body.bookings.find(
        (b: { status: string }) => b.status === 'checked_out'
      );
      expect(checkedOutBooking).toBeDefined();

      const res = await request(app)
        .post(`/api/staff/bookings/${checkedOutBooking._id}/check-in`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Cannot check in a booking in "checked_out" status');
    });

    it('prevents check-out of confirmed booking (not checked in)', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const confirmedBooking = overview.body.bookings.find(
        (b: { status: string }) => b.status === 'confirmed'
      );
      expect(confirmedBooking).toBeDefined();

      const res = await request(app)
        .post(`/api/staff/bookings/${confirmedBooking._id}/check-out`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Cannot check out a booking in "confirmed" status');
    });

    it('prevents double check-out', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const checkedOutBooking = overview.body.bookings.find(
        (b: { status: string }) => b.status === 'checked_out'
      );
      expect(checkedOutBooking).toBeDefined();

      const res = await request(app)
        .post(`/api/staff/bookings/${checkedOutBooking._id}/check-out`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Cannot check out a booking in "checked_out" status');
    });

    it('enforces resort scope for staff on check-in', async () => {
      const resortsRes = await request(app).get('/api/resorts');
      const zermatt = resortsRes.body.resorts.find((r: { slug: string }) => r.slug === 'alpenhaus-solitude-sanctuary');
      expect(zermatt).toBeDefined();

      const overview = await request(app)
        .get('/api/staff/overview')
        .query({ resortId: zermatt._id })
        .set('Authorization', `Bearer ${adminToken}`);
      expect(overview.status).toBe(200);

      const zermattBooking = overview.body.bookings.find(
        (b: { status: string }) => b.status === 'confirmed'
      );
      expect(zermattBooking).toBeDefined();

      // Staff user (assigned to maldives) cannot check in zermatt booking
      const res = await request(app)
        .post(`/api/staff/bookings/${zermattBooking._id}/check-in`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(403);
      expect(res.body.error).toContain('Cannot check in bookings outside your assigned resort');
    });

    it('enforces resort scope for staff on check-out', async () => {
      const resortsRes = await request(app).get('/api/resorts');
      const zermatt = resortsRes.body.resorts.find((r: { slug: string }) => r.slug === 'alpenhaus-solitude-sanctuary');
      expect(zermatt).toBeDefined();

      const overview = await request(app)
        .get('/api/staff/overview')
        .query({ resortId: zermatt._id })
        .set('Authorization', `Bearer ${adminToken}`);
      expect(overview.status).toBe(200);

      const zermattBooking = overview.body.bookings.find(
        (b: { status: string }) => b.status === 'checked_in'
      );
      expect(zermattBooking).toBeDefined();

      // Staff user (assigned to maldives) cannot check out zermatt booking
      const res = await request(app)
        .post(`/api/staff/bookings/${zermattBooking._id}/check-out`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(403);
      expect(res.body.error).toContain('Cannot check out bookings outside your assigned resort');
    });

    it('allows admin to check in/check out across resorts', async () => {
      const resortsRes = await request(app).get('/api/resorts');
      const zermatt = resortsRes.body.resorts.find((r: { slug: string }) => r.slug === 'alpenhaus-solitude-sanctuary');
      expect(zermatt).toBeDefined();

      const overview = await request(app)
        .get('/api/staff/overview')
        .query({ resortId: zermatt._id })
        .set('Authorization', `Bearer ${adminToken}`);
      expect(overview.status).toBe(200);

      const zermattBooking = overview.body.bookings.find(
        (b: { status: string }) => b.status === 'confirmed'
      );
      expect(zermattBooking).toBeDefined();

      // Admin can check in
      const checkInRes = await request(app)
        .post(`/api/staff/bookings/${zermattBooking._id}/check-in`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(checkInRes.status).toBe(200);
      expect(checkInRes.body.booking.status).toBe('checked_in');

      // Admin can check out
      const checkOutRes = await request(app)
        .post(`/api/staff/bookings/${zermattBooking._id}/check-out`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(checkOutRes.status).toBe(200);
      expect(checkOutRes.body.booking.status).toBe('checked_out');
    });

    it('audit logs check-in and check-out actions', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const confirmedBooking = overview.body.bookings.find(
        (b: { status: string }) => b.status === 'confirmed'
      );
      expect(confirmedBooking).toBeDefined();

      // Check in
      await request(app)
        .post(`/api/staff/bookings/${confirmedBooking._id}/check-in`)
        .set('Authorization', `Bearer ${staffToken}`);

      // Check out
      await request(app)
        .post(`/api/staff/bookings/${confirmedBooking._id}/check-out`)
        .set('Authorization', `Bearer ${staffToken}`);

      const auditRes = await request(app)
        .get('/api/admin/overview')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(auditRes.status).toBe(200);

      const checkInLog = auditRes.body.auditLogs.find(
        (l: { action: string; entityId: string }) =>
          l.action === 'GUEST_CHECKED_IN' && l.entityId === confirmedBooking._id
      );
      expect(checkInLog).toBeDefined();
      expect(checkInLog.details).toContain(confirmedBooking.bookingCode);

      const checkOutLog = auditRes.body.auditLogs.find(
        (l: { action: string; entityId: string }) =>
          l.action === 'GUEST_CHECKED_OUT' && l.entityId === confirmedBooking._id
      );
      expect(checkOutLog).toBeDefined();
      expect(checkOutLog.details).toContain(confirmedBooking.bookingCode);
      expect(checkOutLog.details).toContain('room marked dirty');
    });

    it('returns populated booking with guest, room, and room type details on check-in', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const confirmedBooking = overview.body.bookings.find(
        (b: { status: string }) => b.status === 'confirmed'
      );
      expect(confirmedBooking).toBeDefined();

      const res = await request(app)
        .post(`/api/staff/bookings/${confirmedBooking._id}/check-in`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      expect(res.body.booking).toBeDefined();
      expect(res.body.booking.guestId).toBeDefined();
      expect(res.body.booking.guestId.fullName).toBeDefined();
      expect(res.body.booking.roomId).toBeDefined();
      expect(res.body.booking.roomId.roomNumber).toBeDefined();
      expect(res.body.booking.roomTypeId).toBeDefined();
      expect(res.body.booking.roomTypeId.name).toBeDefined();
    });

    it('returns populated booking with guest, room, and room type details on check-out', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const checkedInBooking = overview.body.bookings.find(
        (b: { status: string }) => b.status === 'checked_in'
      );
      expect(checkedInBooking).toBeDefined();

      const res = await request(app)
        .post(`/api/staff/bookings/${checkedInBooking._id}/check-out`)
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      expect(res.body.booking).toBeDefined();
      expect(res.body.booking.guestId).toBeDefined();
      expect(res.body.booking.guestId.fullName).toBeDefined();
      expect(res.body.booking.roomId).toBeDefined();
      expect(res.body.booking.roomId.roomNumber).toBeDefined();
      expect(res.body.booking.roomTypeId).toBeDefined();
      expect(res.body.booking.roomTypeId.name).toBeDefined();
    });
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

  describe('Admin resort onboarding checklist', () => {
    const makeManager = async () => {
      const { User } = await import('../models/User.js');
      return User.create({
        fullName: 'Checklist Resort Manager',
        email: `checklist-manager-${Date.now()}-${Math.random()}@example.com`,
        passwordHash: 'test-only-hash',
        role: 'manager',
        isActive: true,
        assignedResortId: null,
      });
    };

    const makeDraft = async () => {
      const response = await request(app)
        .post('/api/admin/resort-onboarding/drafts')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(response.status).toBe(201);
      return response.body as { draft: { resortId: string }; checklist: Array<{ id: string; status: string }> };
    };

    const fillDraft = async (resortId: string, managerId: string) => request(app)
      .patch(`/api/admin/resort-onboarding/drafts/${resortId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        profile: { name: 'Evidence Cove Resort', tagline: 'Quiet island stays', description: 'A considered coastal retreat with private villas and island dining.' },
        contact: { email: 'hello@evidencecove.example', phone: '+1 555 010 2222' },
        location: { city: 'Blue Bay', country: 'Fiji' },
        amenities: ['Private beach', 'Spa'],
        images: { heroImage: 'https://example.com/hero.jpg', gallery: ['https://example.com/room.jpg'] },
        managerId,
        operations: { checkInTime: '15:00', checkOutTime: '11:00' },
      });

    const uploadEvidence = async (resortId: string, step: string) => {
      const pdfBytes = Buffer.from('%PDF-1.4\nverified attachment');
      return request(app)
        .post(`/api/admin/resort-onboarding/drafts/${resortId}/evidence/${step}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          mimeType: 'application/pdf',
          originalName: `${step}-evidence.pdf`,
          dataBase64: `data:application/pdf;base64,${pdfBytes.toString('base64')}`,
        });
    };

    const cleanupDraft = async (resortId: string, managerId?: string) => {
      const { ResortOnboardingDraft } = await import('../models/ResortOnboardingDraft.js');
      const fs = await import('fs/promises');
      const path = await import('path');
      const { privateOnboardingRoot } = await import('../services/resortOnboarding.js');
      await Promise.all([
        ResortOnboardingDraft.deleteOne({ resortId }),
        Resort.deleteOne({ _id: resortId }),
        managerId ? (await import('../models/User.js')).User.deleteOne({ _id: managerId }) : Promise.resolve(),
        fs.rm(path.resolve(privateOnboardingRoot, resortId), { recursive: true, force: true }),
      ]);
    };

    it('creates and persists a draft checklist and audits its creation', async () => {
      const { AuditLog } = await import('../models/AuditLog.js');
      const draft = await makeDraft();
      try {
        expect(draft.checklist).toHaveLength(7);
        expect(draft.checklist.every((step) => step.status === 'pending')).toBe(true);
        const resumed = await request(app)
          .get(`/api/admin/resort-onboarding/drafts/${draft.draft.resortId}`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(resumed.status).toBe(200);
        expect(resumed.body.draft.resortId).toBe(draft.draft.resortId);
        expect(await AuditLog.findOne({ action: 'RESORT_ONBOARDING_DRAFT_CREATED', entityId: draft.draft.resortId })).toBeTruthy();
      } finally {
        await cleanupDraft(draft.draft.resortId);
      }
    });

    it('rejects text-only evidence, validates uploaded evidence, and audits completed steps', async () => {
      const { AuditLog } = await import('../models/AuditLog.js');
      const manager = await makeManager();
      const draft = await makeDraft();
      try {
        const save = await fillDraft(draft.draft.resortId, manager._id.toString());
        expect(save.status).toBe(200);

        const arbitraryText = await request(app)
          .post(`/api/admin/resort-onboarding/drafts/${draft.draft.resortId}/evidence/contact`)
          .set('Authorization', `Bearer ${adminToken}`)
          .send({ mimeType: 'text/plain', originalName: 'proof.txt', dataBase64: Buffer.from('verified').toString('base64') });
        expect(arbitraryText.status).toBe(400);

        for (const step of ['contact', 'location', 'manager']) {
          const evidence = await uploadEvidence(draft.draft.resortId, step);
          expect(evidence.status).toBe(200);
        }

        const resumed = await request(app)
          .get(`/api/admin/resort-onboarding/drafts/${draft.draft.resortId}`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(resumed.body.checklist.every((step: { status: string }) => step.status === 'complete')).toBe(true);
        expect(await AuditLog.findOne({ action: 'RESORT_ONBOARDING_STEP_COMPLETED', entityId: draft.draft.resortId })).toBeTruthy();
      } finally {
        await cleanupDraft(draft.draft.resortId, manager._id.toString());
      }
    });

    it('rejects incomplete publication, audits the validation failure, and creates no resort', async () => {
      const { AuditLog } = await import('../models/AuditLog.js');
      const draft = await makeDraft();
      try {
        const response = await request(app)
          .post(`/api/admin/resort-onboarding/drafts/${draft.draft.resortId}/publish`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(response.status).toBe(422);
        expect(await Resort.findById(draft.draft.resortId)).toBeNull();
        expect(await AuditLog.findOne({ action: 'RESORT_ONBOARDING_PUBLISH_VALIDATION_FAILED', entityId: draft.draft.resortId })).toBeTruthy();
      } finally {
        await cleanupDraft(draft.draft.resortId);
      }
    });

    it('publishes a validated resort once, assigns its manager, and records the publication audit event', async () => {
      const { AuditLog } = await import('../models/AuditLog.js');
      const manager = await makeManager();
      const draft = await makeDraft();
      try {
        expect((await fillDraft(draft.draft.resortId, manager._id.toString())).status).toBe(200);
        for (const step of ['contact', 'location', 'manager']) expect((await uploadEvidence(draft.draft.resortId, step)).status).toBe(200);

        const published = await request(app)
          .post(`/api/admin/resort-onboarding/drafts/${draft.draft.resortId}/publish`)
          .set('Authorization', `Bearer ${adminToken}`);
        expect(published.status).toBe(201);
        expect(published.body.resort._id).toBe(draft.draft.resortId);
        expect(published.body.resort.status).toBe('active');
        expect(published.body.resort.contactEmail).toBe('hello@evidencecove.example');
        const assignedManager = await (await import('../models/User.js')).User.findById(manager._id);
        expect(assignedManager?.assignedResortId?.toString()).toBe(draft.draft.resortId);
        expect(await AuditLog.findOne({ action: 'RESORT_ONBOARDING_PUBLISHED', entityId: draft.draft.resortId })).toBeTruthy();
      } finally {
        await cleanupDraft(draft.draft.resortId, manager._id.toString());
      }
    });

    it('restricts drafts and publication to platform administrators', async () => {
      const draft = await makeDraft();
      try {
        const managerRead = await request(app)
          .get(`/api/admin/resort-onboarding/drafts/${draft.draft.resortId}`)
          .set('Authorization', `Bearer ${managerToken}`);
        expect(managerRead.status).toBe(403);
        const unauthenticated = await request(app).post(`/api/admin/resort-onboarding/drafts/${draft.draft.resortId}/publish`);
        expect(unauthenticated.status).toBe(401);
      } finally {
        await cleanupDraft(draft.draft.resortId);
      }
    });
  });

  it('creates a room category and enforces validation, duplicates, auth, and resort ownership', async () => {
    const analyticsRes = await request(app)
      .get('/api/manager/analytics')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(analyticsRes.status).toBe(200);
    const assignedResortId = analyticsRes.body.activeResortId;
    const otherResort = analyticsRes.body.resorts.find(
      (r: { _id: string }) => r._id !== assignedResortId
    );

    // Unauthorized access (no token & guest role)
    const unauthRes = await request(app).post('/api/manager/room-types').send({
      name: 'Unauth Suite',
      category: 'suite',
      description: 'Should not be created without auth',
      basePrice: 200,
      maxGuests: 2,
    });
    expect(unauthRes.status).toBe(401);

    const guestRes = await request(app)
      .post('/api/manager/room-types')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        name: 'Guest Suite',
        category: 'suite',
        description: 'Should not be created by guest',
        basePrice: 200,
        maxGuests: 2,
      });
    expect(guestRes.status).toBe(403);

    // Invalid fields
    const invalidRes = await request(app)
      .post('/api/manager/room-types')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        resortId: assignedResortId,
        name: 'A',
        category: 'suite',
        description: 'short',
        basePrice: 10,
        maxGuests: 20,
      });
    expect(invalidRes.status).toBe(400);

    // Cross-resort access
    if (otherResort) {
      const crossRes = await request(app)
        .post('/api/manager/room-types')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          resortId: otherResort._id,
          name: 'Cross Resort Suite',
          category: 'suite',
          description: 'Attempting to create in another resort',
          basePrice: 300,
          maxGuests: 2,
        });
      expect(crossRes.status).toBe(403);
    }

    // Valid category creation
    const createRes = await request(app)
      .post('/api/manager/room-types')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        resortId: assignedResortId,
        name: 'Lagoon Horizon Suite',
        category: 'suite',
        description: 'Spacious oceanfront suite with private terrace and plunge pool.',
        basePrice: 450,
        maxGuests: 4,
        amenities: ['Ocean View', 'Plunge Pool'],
        accessibilityFeatures: ['step_free_access'],
        imageUrl: 'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80',
        active: true,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.roomType.name).toBe('Lagoon Horizon Suite');
    expect(createRes.body.roomType.active).toBe(true);
    expect(createRes.body.roomType.accessibilityFeatures).toEqual(['step_free_access']);

    // Duplicate category name (case-insensitive)
    const dupRes = await request(app)
      .post('/api/manager/room-types')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        resortId: assignedResortId,
        name: 'lagoon horizon suite',
        category: 'suite',
        description: 'Duplicate name in the same resort should fail.',
        basePrice: 480,
        maxGuests: 4,
      });
    expect(dupRes.status).toBe(409);
  });

  it('filters resorts and room categories by manager-maintained accessibility features', async () => {
    const analyticsRes = await request(app)
      .get('/api/manager/analytics')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(analyticsRes.status).toBe(200);
    const assignedResortId = analyticsRes.body.activeResortId;
    const roomType = await RoomType.findOne({ resortId: assignedResortId }).lean();
    if (!roomType) throw new Error('Expected a room category for accessibility filter tests.');

    const originalFeatures = roomType.accessibilityFeatures ?? [];
    try {
      const updateRes = await request(app)
        .patch(`/api/manager/room-types/${roomType._id}`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ accessibilityFeatures: ['step_free_access', 'roll_in_shower'] });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.roomType.accessibilityFeatures).toEqual([
        'step_free_access',
        'roll_in_shower',
      ]);

      const invalidUpdate = await request(app)
        .patch(`/api/manager/room-types/${roomType._id}`)
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ accessibilityFeatures: ['unknown_feature'] });
      expect(invalidUpdate.status).toBe(400);

      const resortsRes = await request(app)
        .get('/api/resorts')
        .query({ accessibility: ['step_free_access', 'roll_in_shower'] });
      expect(resortsRes.status).toBe(200);
      expect(resortsRes.body.resorts.map((resort: { _id: string }) => resort._id)).toEqual([
        assignedResortId,
      ]);

      const resort = await Resort.findById(assignedResortId).select('slug').lean();
      if (!resort) throw new Error('Expected the assigned resort for accessibility filter tests.');
      const detailRes = await request(app)
        .get(`/api/resorts/${resort.slug}`)
        .query({ accessibility: ['step_free_access', 'roll_in_shower'] });
      expect(detailRes.status).toBe(200);
      expect(detailRes.body.roomTypes.map((category: { _id: string }) => category._id)).toEqual([
        roomType._id.toString(),
      ]);

      const invalidFilter = await request(app)
        .get('/api/resorts')
        .query({ accessibility: 'unknown_feature' });
      expect(invalidFilter.status).toBe(400);
    } finally {
      await RoomType.findByIdAndUpdate(roomType._id, {
        accessibilityFeatures: originalFeatures,
      });
    }
  });

  describe('Staff Dashboard Booking Filters', () => {
    it('filters bookings by search query (booking code)', async () => {
      const res = await request(app)
        .get('/api/staff/overview')
        .query({ search: 'AUR-90421A' })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      expect(res.body.bookings).toHaveLength(1);
      expect(res.body.bookings[0].bookingCode).toBe('AUR-90421A');
      expect(res.body.appliedFilters.search).toBe('AUR-90421A');
    });

    it('filters bookings by search query (guest name)', async () => {
      const res = await request(app)
        .get('/api/staff/overview')
        .query({ search: 'Elena' })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      expect(res.body.bookings.length).toBeGreaterThan(0);
      res.body.bookings.forEach((b: { guestId: { fullName: string } }) => {
        expect(b.guestId.fullName.toLowerCase()).toContain('elena');
      });
      expect(res.body.appliedFilters.search).toBe('Elena');
    });

    it('filters bookings by status', async () => {
      const res = await request(app)
        .get('/api/staff/overview')
        .query({ status: 'confirmed' })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      res.body.bookings.forEach((b: { status: string }) => {
        expect(b.status).toBe('confirmed');
      });
      expect(res.body.appliedFilters.status).toBe('confirmed');
    });

    it('filters arrivals (check-in today, confirmed)', async () => {
      const res = await request(app)
        .get('/api/staff/overview')
        .query({ view: 'arrivals' })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      res.body.bookings.forEach((b: { status: string }) => {
        expect(b.status).toBe('confirmed');
      });
      expect(res.body.appliedFilters.view).toBe('arrivals');
    });

    it('filters in-house guests (checked_in)', async () => {
      const res = await request(app)
        .get('/api/staff/overview')
        .query({ view: 'in-house' })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      res.body.bookings.forEach((b: { status: string }) => {
        expect(b.status).toBe('checked_in');
      });
      expect(res.body.appliedFilters.view).toBe('in-house');
    });

    it('filters departures (check-out today, checked_in)', async () => {
      const res = await request(app)
        .get('/api/staff/overview')
        .query({ view: 'departures' })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      res.body.bookings.forEach((b: { status: string }) => {
        expect(b.status).toBe('checked_in');
      });
      expect(res.body.appliedFilters.view).toBe('departures');
    });

    it('returns empty array when no bookings match filters', async () => {
      const res = await request(app)
        .get('/api/staff/overview')
        .query({ search: 'NONEXISTENT' })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      expect(res.body.bookings).toHaveLength(0);
      expect(res.body.appliedFilters.search).toBe('NONEXISTENT');
    });

    it('preserves resort scope for staff users', async () => {
      const res = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      // Staff user is assigned to maldives resort
      res.body.bookings.forEach((b: { resortId: { _id: string } }) => {
        expect(b.resortId._id).toBeDefined();
      });
    });

    it('allows admin to override resort scope with explicit resortId', async () => {
      const resortsRes = await request(app).get('/api/resorts');
      const zermatt = resortsRes.body.resorts.find((r: { slug: string }) => r.slug === 'alpenhaus-solitude-sanctuary');
      expect(zermatt).toBeDefined();

      const res = await request(app)
        .get('/api/staff/overview')
        .query({ resortId: zermatt._id })
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.activeResortId).toBe(zermatt._id);
    });
  });

  describe('Operational activity log', () => {
    const path = '/api/staff/activity';
    const activity = (token = staffToken) => request(app).get(path).set('Authorization', `Bearer ${token}`);

    it('returns only recorded resort activity, newest first, with combined UTC date and type filters', async () => {
      const actor = await mongoose.model('User').findOne({ email: 'staff@aurelia.com' }).orFail();
      const scope = { resortId: actor.assignedResortId };
      const booking = await Booking.findOne(scope).orFail();
      const room = await Room.findOne(scope).orFail();
      const ticket = await ServiceRequest.findOne(scope).orFail();
      const outside = await Room.findOne({ roomNumber: '402' }).orFail();
      const date = '2020-04-15';
      const entry = (action: string, entityType: string, entityId: string, time: string) => ({
        action, entityType, entityId, actorId: actor.id, actorRole: 'staff', actorEmail: actor.email,
        createdAt: new Date(`${date}T${time}Z`), details: 'Test activity',
      });
      const logs = await AuditLog.insertMany([
        entry('GUEST_CHECKED_IN', 'Booking', booking.id, '00:00:00'),
        entry('SERVICE_TICKET_UPDATED', 'ServiceRequest', ticket.id, '12:30:00'),
        entry('GUEST_CHECKED_OUT', 'Booking', booking.id, '23:59:59.999'),
        entry('CLEANING_ASSIGNED', 'Room', room.id, '10:00:00'),
        entry('ROOM_STATUS_UPDATED', 'Room', outside.id, '10:01:00'),
        entry('ROOM_STATUS_UPDATED', 'Room', new mongoose.Types.ObjectId().toString(), '10:02:00'),
        entry('BOOKING_CREATED', 'Booking', booking.id, '11:00:00'),
      ]);
      try {
        const { body } = await activity().query({ date }).expect(200);
        expect(body.events.map((e: { action: string }) => e.action)).toEqual([
          'GUEST_CHECKED_OUT', 'SERVICE_TICKET_UPDATED', 'CLEANING_ASSIGNED', 'GUEST_CHECKED_IN',
        ]);
        expect(body.events[0]).toMatchObject({ actor: actor.fullName, createdAt: date + 'T23:59:59.999Z' });
        const filtered = await activity().query({ date, type: 'housekeeping' }).expect(200);
        expect(filtered.body.events).toEqual([body.events[2]]);
        expect((await activity().query({ date: '2020-04-16' }).expect(200)).body.events).toEqual([]);
      } finally {
        await AuditLog.deleteMany({ _id: { $in: logs.map(log => log._id) } });
      }
    });

    it('blocks guests, anonymous users and resort overrides and validates activity filters', async () => {
      const other = await Resort.findOne({ slug: 'alpenhaus-solitude-sanctuary' }).orFail();
      await request(app).get(path).expect(401);
      await activity(guestToken).expect(403);
      await activity().query({ resortId: other.id }).expect(403);
      await activity().query({ date: '2026-02-30' }).expect(400);
      await activity().query({ type: 'admin' }).expect(400);
    });
  });

  describe('Shift handover notes', () => {
    const path = '/api/staff/handover-notes';
    const payload = { category: 'pending_task', note: '  Check laundry delivery  ' };
    const post = (token = staffToken) => request(app).post(path).set('Authorization', `Bearer ${token}`);
    const get = (token = staffToken) => request(app).get(path).set('Authorization', `Bearer ${token}`);

    it('persists the authenticated author and server timestamp and returns newest first', async () => {
      const staff = await mongoose.model('User').findOne({ email: 'staff@aurelia.com' }).orFail();
      const first = (await post().send(payload).expect(201)).body.note;
      expect(first).toMatchObject({
        authorId: staff.id, authorName: staff.fullName, resortId: staff.assignedResortId.toString(),
        note: 'Check laundry delivery', category: 'pending_task',
      });
      expect(Date.parse(first.createdAt)).toBeGreaterThan(0);
      const second = (await post().send({ category: 'guest_request', note: 'Deliver extra pillows.' }).expect(201)).body.note;
      const { body } = await get().expect(200);
      expect(body.notes.slice(0, 2)).toEqual([
        expect.objectContaining({ _id: second._id, category: 'guest_request' }),
        expect.objectContaining({ _id: first._id, authorName: staff.fullName, createdAt: first.createdAt }),
      ]);
    });

    it('isolates resort notes and rejects unauthorized reads and writes', async () => {
      const resort = await Resort.findOne({ slug: 'alpenhaus-solitude-sanctuary' }).orFail();
      const scope = { resortId: resort.id };
      const other = await post(adminToken).query(scope).send({ category: 'operational_issue', note: 'Elevator inspection' }).expect(201);
      await get().query(scope).expect(403);
      await post().query(scope).send(payload).expect(403);
      await get(guestToken).expect(403);
      await post(guestToken).send(payload).expect(403);
      await request(app).get(path).expect(401);
      expect((await get().expect(200)).body.notes).not.toContainEqual(expect.objectContaining({ _id: other.body.note._id }));
    });

    it('rejects blank notes, invalid categories and forged authors or timestamps', async () => {
      for (const fields of [{ note: '  ' }, { category: 'invalid' }, { authorName: 'Other' }, { createdAt: new Date() }]) {
        await post().send({ ...payload, ...fields }).expect(400);
      }
    });
  });

  describe('Staff Dashboard Ticket Assignment & Priority', () => {
    beforeEach(async () => {
      // Reset service requests to seed state before each test
      await mongoose.model('ServiceRequest').deleteMany({});
      const resorts = await Resort.find({}).lean();
      const maldivesResort = resorts.find((r) => r.slug === 'aurelia-coral-cove');
      const rooms = await Room.find({ resortId: maldivesResort._id }).lean();
      const bookings = await Booking.find({ resortId: maldivesResort._id }).lean();
      const users = await mongoose.model('User').find({}).lean();
      const guestUser = users.find((u) => u.email === 'guest@aurelia.com');
      const staffUser = users.find((u) => u.email === 'staff@aurelia.com');

      await mongoose.model('ServiceRequest').insertMany([
        {
          resortId: maldivesResort._id,
          bookingId: bookings[0]._id,
          roomId: rooms[0]._id,
          guestId: guestUser._id,
          category: 'spa',
          title: 'Reserve sunset couples massage at 17:30',
          notes: 'Prefer overwater pavilion #2 if available.',
          priority: 'high',
          status: 'open',
        },
        {
          resortId: maldivesResort._id,
          bookingId: bookings[0]._id,
          roomId: rooms[0]._id,
          guestId: guestUser._id,
          category: 'housekeeping',
          title: 'Extra beach towels and turndown service',
          notes: 'Please replenish chilled sparkling water.',
          priority: 'normal',
          status: 'in_progress',
          assignedTo: staffUser._id,
        },
      ]);
    });

    const reportIssue = (roomId: string, token = staffToken) => request(app).post('/api/staff/tickets')
      .set('Authorization', `Bearer ${token}`).send({ roomId, description: 'Leaking sink', priority: 'high' });

    it('filters overdue open and in-progress tickets by current priority and removes resolved alerts', async () => {
      const auth = `Bearer ${staffToken}`;
      const overdue = () => request(app).get('/api/staff/overview?ticketStatus=overdue').set('Authorization', auth).expect(200);
      const high = await ServiceRequest.findOne({ priority: 'high' }).orFail();
      const normal = await ServiceRequest.findOne({ priority: 'normal' }).orFail();
      const createdAt = new Date(Date.now() - (env.ticketHours.high + 1) * 3600000);
      await ServiceRequest.collection.updateMany({}, { $set: { createdAt } });
      const first = (await overdue()).body;
      expect(first.tickets.map((t: { _id: string }) => t._id)).toEqual([high.id]);
      expect(first.ticketDeadlines).toContainEqual(expect.objectContaining({
        _id: normal.id, assignee: expect.any(String),
        due: new Date(createdAt.getTime() + env.ticketHours.normal * 3600000).toISOString(),
      }));
      await request(app).patch(`/api/staff/tickets/${normal.id}`).set('Authorization', auth).send({ priority: 'urgent' }).expect(200);
      expect((await overdue()).body.tickets).toHaveLength(2);
      await request(app).patch(`/api/staff/tickets/${high.id}`).set('Authorization', auth).send({ status: 'resolved' }).expect(200);
      const final = (await overdue()).body;
      expect(final.tickets).toEqual([expect.objectContaining({ _id: normal.id, status: 'in_progress' })]);
      expect(final.ticketDeadlines).toEqual([expect.objectContaining({ _id: normal.id })]);
    });

    it('keeps deadline counts resort-scoped and independent of ticket list filters', async () => {
      const other = await Room.findOne({ roomNumber: '402' }).orFail();
      const { body: { ticket } } = await reportIssue(other.id, adminToken).expect(201);
      await ServiceRequest.collection.updateMany({}, { $set: { createdAt: new Date(0) } });
      const query = { ticketStatus: 'overdue', ticketPriority: 'high' };
      const overview = () => request(app).get('/api/staff/overview').query(query);
      await overview().set('Authorization', `Bearer ${guestToken}`).expect(403);
      await overview().query({ resortId: other.resortId.toString() }).set('Authorization', `Bearer ${staffToken}`).expect(403);
      const { body } = await overview().set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(body.ticketDeadlines).toHaveLength(2);
      expect(body.ticketDeadlines).not.toContainEqual(expect.objectContaining({ _id: ticket._id }));
      expect(body.tickets).toEqual([expect.objectContaining({ priority: 'high' })]);
      expect(body.tickets[0]._id).not.toBe(ticket._id);
    });

    it('orders recorded ticket events and distinguishes the actor from the assignee', async () => {
      const auth = `Bearer ${staffToken}`;
      const room = await Room.findOne({ roomNumber: '101' }).orFail();
      const { body: { ticket } } = await reportIssue(room.id).expect(201);
      const User = mongoose.model('User');
      const actor = await User.findOne({ email: 'staff@aurelia.com' }).orFail();
      const assignee = await User.findOne({ email: 'staff2@aurelia.com' }).orFail();
      for (const change of [{ assignedTo: assignee.id }, { assignedTo: assignee.id }, { priority: 'urgent' }, { status: 'in_progress' }]) {
        await request(app).patch(`/api/staff/tickets/${ticket._id}`).set('Authorization', auth).send(change).expect(200);
      }
      const { body } = await request(app).get('/api/staff/overview').set('Authorization', auth).expect(200);
      const { activity } = body.tickets.find((t: { _id: string }) => t._id === ticket._id);
      expect(activity.map((event: { description: string }) => event.description)).toEqual([
        'Ticket created', `assignee: Unassigned -> ${assignee.fullName}`, 'priority: high -> urgent', 'status: open -> in_progress',
      ]);
      const times = activity.map((event: { createdAt: string }) => Date.parse(event.createdAt));
      expect(times).toEqual([...times].sort((a, b) => a - b));
      for (const event of activity) expect(event.actor).toBe(actor.fullName);
    });

    it('uses only the creation timestamp when a ticket has no audit trail', async () => {
      const { body } = await request(app).get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      const assigned = body.tickets.find((t: { assignedTo: unknown }) => t.assignedTo);
      expect(assigned.activity).toEqual([{ description: 'Ticket created', createdAt: assigned.createdAt, actor: null }]);
    });

    it('keeps ticket history restricted to authorized resort tickets', async () => {
      const outside = await Room.findOne({ roomNumber: '402' }).orFail();
      const { body: { ticket } } = await reportIssue(outside.id, adminToken).expect(201);
      const overview = () => request(app).get('/api/staff/overview');
      await overview().set('Authorization', `Bearer ${guestToken}`).expect(403);
      await overview().query({ resortId: outside.resortId.toString() }).set('Authorization', `Bearer ${staffToken}`).expect(403);
      const { body } = await overview().set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(body.tickets).not.toContainEqual(expect.objectContaining({ _id: ticket._id }));
      expect(body.tickets.flatMap((t: { activity: unknown[] }) => t.activity)).toHaveLength(2);
    });

    it('tracks staff maintenance through service tickets without changing occupancy or notifying guests', async () => {
      const room = await Room.findOneAndUpdate({ roomNumber: '101' }, { housekeepingStatus: 'occupied' }).orFail();
      try {
        const { body: { ticket } } = await reportIssue(room.id).expect(201);
        expect(ticket).toMatchObject({
          category: 'maintenance', roomId: room.id, resortId: room.resortId.toString(),
          notes: 'Leaking sink', priority: 'high', status: 'open',
        });
        expect(ticket.guestId).toBeUndefined();
        const auth = `Bearer ${staffToken}`;
        await request(app).patch(`/api/staff/tickets/${ticket._id}`).set('Authorization', auth)
          .send({ status: 'in_progress' }).expect(200);
        const overview = await request(app).get('/api/staff/overview').set('Authorization', auth).expect(200);
        expect(overview.body.tickets).toContainEqual(expect.objectContaining({
          _id: ticket._id, status: 'in_progress', roomId: expect.objectContaining({ roomNumber: '101' }),
        }));
        expect((await Room.findById(room.id))?.housekeepingStatus).toBe('occupied');
        const guest = await request(app).get('/api/guest-services').set('Authorization', `Bearer ${guestToken}`).expect(200);
        expect(guest.body.requests).not.toContainEqual(expect.objectContaining({ _id: ticket._id }));
      } finally {
        await Room.updateOne({ _id: room.id }, { housekeepingStatus: room.housekeepingStatus });
      }
    });

    it('rejects unauthorized and invalid room reports and cross-resort ticket updates', async () => {
      const room = await Room.findOne({ roomNumber: '402' }).orFail();
      await reportIssue(room.id, guestToken).expect(403);
      await reportIssue(room.id).expect(403);
      const { body: { ticket } } = await reportIssue(room.id, adminToken).expect(201);
      await request(app).patch(`/api/staff/tickets/${ticket._id}`).set('Authorization', `Bearer ${staffToken}`)
        .send({ status: 'resolved' }).expect(403);
      for (const fields of [{ description: '   ', priority: 'low' }, { description: 'Leaking sink', priority: 'invalid' }]) {
        await request(app).post('/api/staff/tickets').set('Authorization', `Bearer ${staffToken}`)
          .send({ roomId: room.id, ...fields }).expect(400);
      }
    });

    it('returns staffUsers list in overview for assignee dropdown', async () => {
      const res = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.staffUsers)).toBe(true);
      expect(res.body.staffUsers.length).toBeGreaterThan(0);
      expect(res.body.staffUsers[0]).toHaveProperty('fullName');
      expect(res.body.staffUsers[0]).toHaveProperty('email');
    });

    it('filters tickets by assignee', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const ticket = overview.body.tickets[0];
      expect(ticket).toBeDefined();

      const staffUser = overview.body.staffUsers[0];
      const assignRes = await request(app)
        .patch(`/api/staff/tickets/${ticket._id}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ assignedTo: staffUser._id });
      expect(assignRes.status).toBe(200);
      expect(assignRes.body.ticket.assignedTo).toBeDefined();
      expect(assignRes.body.ticket.assignedTo._id).toBe(staffUser._id);

      const filtered = await request(app)
        .get('/api/staff/overview')
        .query({ ticketAssignee: staffUser._id })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(filtered.status).toBe(200);
      filtered.body.tickets.forEach((t: { assignedTo: { _id: string } }) => {
        expect(t.assignedTo._id).toBe(staffUser._id);
      });
      expect(filtered.body.appliedFilters.ticketAssignee).toBe(staffUser._id);
    });

    it('filters tickets by priority', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const ticket = overview.body.tickets[0];
      expect(ticket).toBeDefined();

      const priorityRes = await request(app)
        .patch(`/api/staff/tickets/${ticket._id}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ priority: 'urgent' });
      expect(priorityRes.status).toBe(200);
      expect(priorityRes.body.ticket.priority).toBe('urgent');

      const filtered = await request(app)
        .get('/api/staff/overview')
        .query({ ticketPriority: 'urgent' })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(filtered.status).toBe(200);
      filtered.body.tickets.forEach((t: { priority: string }) => {
        expect(t.priority).toBe('urgent');
      });
      expect(filtered.body.appliedFilters.ticketPriority).toBe('urgent');
    });

    it('filters tickets by status', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const ticket = overview.body.tickets[0];
      expect(ticket).toBeDefined();

      const statusRes = await request(app)
        .patch(`/api/staff/tickets/${ticket._id}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: 'in_progress' });
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.ticket.status).toBe('in_progress');

      const filtered = await request(app)
        .get('/api/staff/overview')
        .query({ ticketStatus: 'in_progress' })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(filtered.status).toBe(200);
      filtered.body.tickets.forEach((t: { status: string }) => {
        expect(t.status).toBe('in_progress');
      });
      expect(filtered.body.appliedFilters.ticketStatus).toBe('in_progress');
    });

    it('preserves assignee when updating status', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const ticket = overview.body.tickets[0];
      expect(ticket).toBeDefined();

      const staffUser = overview.body.staffUsers[0];

      // Assign ticket
      const assignRes = await request(app)
        .patch(`/api/staff/tickets/${ticket._id}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ assignedTo: staffUser._id });
      expect(assignRes.status).toBe(200);
      expect(assignRes.body.ticket.assignedTo._id).toBe(staffUser._id);

      // Update status - assignee should be preserved
      const statusRes = await request(app)
        .patch(`/api/staff/tickets/${ticket._id}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: 'in_progress' });
      expect(statusRes.status).toBe(200);
      expect(statusRes.body.ticket.status).toBe('in_progress');
      expect(statusRes.body.ticket.assignedTo._id).toBe(staffUser._id);

      // Resolve - assignee should still be preserved
      const resolveRes = await request(app)
        .patch(`/api/staff/tickets/${ticket._id}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ status: 'resolved' });
      expect(resolveRes.status).toBe(200);
      expect(resolveRes.body.ticket.status).toBe('resolved');
      expect(resolveRes.body.ticket.assignedTo._id).toBe(staffUser._id);
    });

    it('allows reassignment of tickets', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const ticket = overview.body.tickets[0];
      expect(ticket).toBeDefined();

      const staffUsers = overview.body.staffUsers;
      expect(staffUsers.length).toBeGreaterThanOrEqual(2);

      // Assign to first staff
      await request(app)
        .patch(`/api/staff/tickets/${ticket._id}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ assignedTo: staffUsers[0]._id });

      // Reassign to second staff
      const reassignRes = await request(app)
        .patch(`/api/staff/tickets/${ticket._id}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ assignedTo: staffUsers[1]._id });
      expect(reassignRes.status).toBe(200);
      expect(reassignRes.body.ticket.assignedTo._id).toBe(staffUsers[1]._id);

      // Unassign
      const unassignRes = await request(app)
        .patch(`/api/staff/tickets/${ticket._id}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ assignedTo: null });
      expect(unassignRes.status).toBe(200);
      expect(unassignRes.body.ticket.assignedTo).toBeNull();
    });

    it('audit logs assignment and priority changes', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const ticket = overview.body.tickets.find((t: { assignedTo?: unknown }) => !t.assignedTo);
      expect(ticket).toBeDefined();

      const staffUser = overview.body.staffUsers[0];

      // Ticket already has priority 'high', change to 'urgent' to trigger audit
      await request(app)
        .patch(`/api/staff/tickets/${ticket._id}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ assignedTo: staffUser._id, priority: 'urgent' });

      const auditRes = await request(app)
        .get('/api/admin/overview')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(auditRes.status).toBe(200);

      const log = auditRes.body.auditLogs.find(
        (l: { action: string; entityId: string }) =>
          l.action === 'SERVICE_TICKET_UPDATED' && l.entityId === ticket._id
      );
      expect(log).toBeDefined();
      expect(log.details).toContain('assignee:');
      expect(log.details).toContain('priority:');
    });

    it('validates assignee must be active staff user', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const ticket = overview.body.tickets[0];
      expect(ticket).toBeDefined();

      // Try to assign to a guest user (invalid)
      const guestRes = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${guestToken}`);
      const guestId = guestRes.body.user.id;

      const invalidAssign = await request(app)
        .patch(`/api/staff/tickets/${ticket._id}`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ assignedTo: guestId });
      expect(invalidAssign.status).toBe(400);
    });
  });

  describe('Staff Dashboard Housekeeping Filters', () => {
    it('combines ready status, type, minimum capacity and floor within the assigned resort', async () => {
      const overview = (query = {}) => request(app).get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`).query(query).expect(200);
      const { body: all } = await overview();
      type Unit = { housekeepingStatus: string; floor: number; roomTypeId: { _id: string; maxGuests: number } };
      const ready = all.rooms.filter((room: Unit) => room.housekeepingStatus === 'available');
      expect(ready.length).toBeGreaterThan(0);
      const { floor, roomTypeId } = ready[0];
      const filters = { roomStatus: 'available', roomFloor: floor, roomType: roomTypeId._id };
      const { body } = await overview({ ...filters, roomGuests: roomTypeId.maxGuests });
      expect(body.rooms).toEqual(ready.filter((room: Unit) =>
        room.floor === floor && room.roomTypeId._id === roomTypeId._id));
      const empty = await overview({ ...filters, roomGuests: roomTypeId.maxGuests + 1 });
      expect(empty.body.rooms).toEqual([]);
      expect(empty.body.roomOptions).toEqual(all.roomOptions);
      expect((await overview()).body.rooms).toEqual(all.rooms);
    });

    it('includes larger rooms and excludes every non-ready status', async () => {
      const res = await request(app).get('/api/staff/overview')
        .query({ roomGuests: 1, roomStatus: 'available' })
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(res.body.rooms).toHaveLength(res.body.occupancy.available);
      for (const room of res.body.rooms) {
        expect(room.housekeepingStatus).toBe('available');
        expect(room.roomTypeId.maxGuests).toBeGreaterThanOrEqual(1);
        expect(room.resortId._id).toBe(res.body.activeResortId);
      }
    });

    it('counts active rooms across the assigned resort before applying housekeeping filters', async () => {
      const { body } = await request(app).get('/api/staff/overview')
        .query({ roomFloor: '99', roomStatus: 'available' })
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(body.rooms).toHaveLength(0);
      const rooms = await Room.find({ resortId: body.activeResortId, isActive: true }).lean();
      expect(rooms.length).toBeGreaterThan(0);
      expect(body.occupancy.total).toBe(rooms.length);
      for (const status of ['occupied', 'available', 'dirty', 'cleaning', 'maintenance']) {
        expect(body.occupancy[status]).toBe(rooms.filter(room => room.housekeepingStatus === status).length);
      }
      expect(body.occupancy.percentage).toBe(Math.round(body.occupancy.occupied * 100 / rooms.length));
    });

    it('reports zero occupancy for a scope with no rooms', async () => {
      const { body } = await request(app).get('/api/staff/overview')
        .query({ resortId: new mongoose.Types.ObjectId().toString() })
        .set('Authorization', `Bearer ${adminToken}`).expect(200);
      expect(body.occupancy).toEqual({
        total: 0, occupied: 0, available: 0, dirty: 0, cleaning: 0, maintenance: 0, percentage: 0,
      });
    });

    it('filters rooms by housekeeping status', async () => {
      const res = await request(app)
        .get('/api/staff/overview')
        .query({ roomStatus: 'available' })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      res.body.rooms.forEach((r: { housekeepingStatus: string }) => {
        expect(r.housekeepingStatus).toBe('available');
      });
      expect(res.body.appliedFilters.roomStatus).toBe('available');
    });

    it('filters rooms by floor', async () => {
      const res = await request(app)
        .get('/api/staff/overview')
        .query({ roomFloor: '1' })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      res.body.rooms.forEach((r: { floor: number }) => {
        expect(r.floor).toBe(1);
      });
      expect(res.body.appliedFilters.roomFloor).toBe('1');
    });

    it('combines room status and floor filters', async () => {
      const res = await request(app)
        .get('/api/staff/overview')
        .query({ roomStatus: 'available', roomFloor: '1' })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      res.body.rooms.forEach((r: { housekeepingStatus: string; floor: number }) => {
        expect(r.housekeepingStatus).toBe('available');
        expect(r.floor).toBe(1);
      });
      expect(res.body.appliedFilters.roomStatus).toBe('available');
      expect(res.body.appliedFilters.roomFloor).toBe('1');
    });

    it('returns empty array when no rooms match filters', async () => {
      const res = await request(app)
        .get('/api/staff/overview')
        .query({ roomStatus: 'maintenance', roomFloor: '99' })
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      expect(res.body.rooms).toHaveLength(0);
    });
  });

  describe('Staff Dashboard Room Status Transitions & Notes', () => {
    beforeEach(async () => {
      // Reset rooms to seed state before each test
      await Room.deleteMany({});
      const resorts = await Resort.find({}).select('_id').lean();
      const maldives = resorts.find((r) => r._id.toString().includes('maldives') || r._id);
      // We need to find the maldives resort by name since we can't easily match by slug after delete
      const maldivesResort = await Resort.findOne({ slug: 'aurelia-coral-cove' });
      const zermattResort = await Resort.findOne({ slug: 'alpenhaus-solitude-sanctuary' });
      const amalfiResort = await Resort.findOne({ slug: 'vela-vista-cliffside' });

      const roomTypes = await mongoose.model('RoomType').find({}).lean();
      const malVilla = roomTypes.find((rt) => rt.name === 'Lagoon Overwater Villa');
      const malCabana = roomTypes.find((rt) => rt.name === 'Beachfront Horizon Cabana');
      const malRes = roomTypes.find((rt) => rt.name === 'Two-Bedroom Ocean Residence');
      const zerSuite = roomTypes.find((rt) => rt.name === 'Matterhorn Panorama Suite');
      const zerVilla = roomTypes.find((rt) => rt.name === 'Timber & Stone Chalet Villa');
      const amaSuite = roomTypes.find((rt) => rt.name === 'Tyrrhenian Terrace Suite');
      const amaPent = roomTypes.find((rt) => rt.name === 'Cliffside Belvedere Penthouse');

      await Room.insertMany([
        { resortId: maldivesResort._id, roomTypeId: malVilla._id, roomNumber: '101', floor: 1, housekeepingStatus: 'occupied' },
        { resortId: maldivesResort._id, roomTypeId: malVilla._id, roomNumber: '102', floor: 1, housekeepingStatus: 'available' },
        { resortId: maldivesResort._id, roomTypeId: malVilla._id, roomNumber: '103', floor: 1, housekeepingStatus: 'cleaning' },
        { resortId: maldivesResort._id, roomTypeId: malCabana._id, roomNumber: '201', floor: 1, housekeepingStatus: 'available' },
        { resortId: maldivesResort._id, roomTypeId: malCabana._id, roomNumber: '202', floor: 1, housekeepingStatus: 'dirty' },
        { resortId: maldivesResort._id, roomTypeId: malRes._id, roomNumber: '301', floor: 2, housekeepingStatus: 'available' },
        { resortId: zermattResort._id, roomTypeId: zerSuite._id, roomNumber: '401', floor: 4, housekeepingStatus: 'occupied' },
        { resortId: zermattResort._id, roomTypeId: zerSuite._id, roomNumber: '402', floor: 4, housekeepingStatus: 'available' },
        { resortId: zermattResort._id, roomTypeId: zerVilla._id, roomNumber: '501', floor: 5, housekeepingStatus: 'available' },
        { resortId: amalfiResort._id, roomTypeId: amaSuite._id, roomNumber: '601', floor: 2, housekeepingStatus: 'available' },
        { resortId: amalfiResort._id, roomTypeId: amaSuite._id, roomNumber: '602', floor: 2, housekeepingStatus: 'available' },
        { resortId: amalfiResort._id, roomTypeId: amaPent._id, roomNumber: '701', floor: 3, housekeepingStatus: 'available' },
      ]);
    });

    const changeRoom = (id: string, body: Record<string, string | boolean>, token = staffToken) =>
      request(app).patch(`/api/staff/rooms/${id}/status`).set('Authorization', `Bearer ${token}`).send(body);

    const items = ['Bed preparation', 'Bathroom cleaning', 'Floor cleaning', 'Towel replacement', 'Toiletries replenishment'];
    const finishItems = async (id: string) => {
      for (const cleaningItem of items) await changeRoom(id, { cleaningItem, checked: true }).expect(200);
    };

    it('persists checklist changes, rejects incomplete cleaning and resets the next cycle', async () => {
      const { id } = await Room.findOne({ roomNumber: '202' }).orFail();
      const finish = () => changeRoom(id, { housekeepingStatus: 'available' });
      await finish().expect(400);
      await changeRoom(id, { housekeepingStatus: 'cleaning' }).expect(200);
      await finishItems(id);
      await changeRoom(id, { cleaningItem: items[0], checked: true }).expect(200);
      await changeRoom(id, { cleaningItem: items[1], checked: false }).expect(200);
      const { body } = await request(app).get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`).expect(200);
      expect(body.cleaningItems).toEqual(items);
      expect(body.rooms.find((room: { _id: string }) => room._id === id).cleaningChecklist)
        .toEqual(items.filter(item => item !== items[1]));
      await finish().expect(409);
      await changeRoom(id, { cleaningItem: items[1], checked: true }).expect(200);
      await finish().expect(200);
      await changeRoom(id, { housekeepingStatus: 'dirty' }).expect(200);
      await changeRoom(id, { housekeepingStatus: 'cleaning' }).expect(200);
      await finish().expect(409);
    });

    it('limits checklist changes to active cleaning rooms and authorized resort staff', async () => {
      const room = await Room.findOne({ roomNumber: '103' }).orFail();
      const outside = await Room.findOne({ roomNumber: '402' }).orFail();
      const dirty = await Room.findOne({ roomNumber: '202' }).orFail();
      const item = { cleaningItem: items[0], checked: true };
      await changeRoom(room.id, item, guestToken).expect(403);
      await changeRoom(outside.id, item).expect(403);
      await changeRoom(dirty.id, item).expect(409);
      await changeRoom(room.id, { ...item, cleaningItem: 'Other' }).expect(400);
      await changeRoom(room.id, { ...item, housekeepingStatus: 'available' }).expect(400);
      await Room.updateOne({ _id: room.id }, { isActive: false });
      await changeRoom(room.id, item).expect(409);
    });

    it('keeps one active cleaning assignment, supports reassignment and clears it on completion', async () => {
      const overview = () => request(app).get('/api/staff/overview').set('Authorization', `Bearer ${staffToken}`).expect(200);
      const { staffUsers, rooms } = (await overview()).body;
      const id = rooms.find((r: { roomNumber: string }) => r.roomNumber === '202')._id;
      const assign = () => changeRoom(id, { assignedTo: staffUsers[0]._id });
      const attempts = await Promise.all([assign(), assign()]);
      expect(attempts.map(r => r.status).sort()).toEqual([200, 409]);
      expect((await overview()).body.rooms).toContainEqual(expect.objectContaining({
        _id: id, assignedTo: staffUsers[0]._id, housekeepingStatus: 'dirty',
      }));
      await changeRoom(id, { housekeepingStatus: 'cleaning' }).expect(200);
      const reassigned = await changeRoom(id, { assignedTo: staffUsers[1]._id }).expect(200);
      expect(reassigned.body.room).toMatchObject({ assignedTo: staffUsers[1]._id, housekeepingStatus: 'cleaning' });
      await finishItems(id);
      await changeRoom(id, { housekeepingStatus: 'available' }).expect(200);
      expect((await Room.findById(id).select('+assignedTo'))?.assignedTo).toBeNull();
      await assign().expect(409);
    });

    it('rejects guest actions, non-staff assignees and cross-resort cleaning assignments', async () => {
      const room = await Room.findOne({ roomNumber: '202' }).orFail();
      const outside = await Room.findOne({ roomNumber: '402' }).orFail();
      const User = mongoose.model('User');
      const guest = await User.findOne({ role: 'guest' }).orFail();
      const staff = await User.findOne({ email: 'staff@aurelia.com' }).orFail();
      await changeRoom(room.id, { assignedTo: staff.id }, guestToken).expect(403);
      await changeRoom(room.id, { assignedTo: guest.id }).expect(400);
      await changeRoom(outside.id, { assignedTo: staff.id }).expect(403);
      await Room.updateOne({ _id: outside.id }, { housekeepingStatus: 'dirty' });
      await changeRoom(outside.id, { assignedTo: staff.id }, adminToken).expect(403);
      expect(await Room.countDocuments({ assignedTo: { $ne: null } })).toBe(0);
    });

    it('updates room housekeeping status with valid transition', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const dirtyRoom = overview.body.rooms.find((r: { housekeepingStatus: string }) => r.housekeepingStatus === 'dirty');
      expect(dirtyRoom).toBeDefined();

      const updateRes = await request(app)
        .patch(`/api/staff/rooms/${dirtyRoom._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ housekeepingStatus: 'cleaning' });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.room.housekeepingStatus).toBe('cleaning');
    });

    it('updates room notes', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const room = overview.body.rooms[0];
      expect(room).toBeDefined();

      const notes = 'Fresh linens needed, guest requested extra pillows';
      const updateRes = await request(app)
        .patch(`/api/staff/rooms/${room._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ notes });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.room.notes).toBe(notes);
    });

    it('updates room status and notes together', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const dirtyRoom = overview.body.rooms.find((r: { housekeepingStatus: string }) => r.housekeepingStatus === 'dirty');
      expect(dirtyRoom).toBeDefined();

      const updateRes = await request(app)
        .patch(`/api/staff/rooms/${dirtyRoom._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ housekeepingStatus: 'cleaning', notes: 'Starting deep clean' });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.room.housekeepingStatus).toBe('cleaning');
      expect(updateRes.body.room.notes).toBe('Starting deep clean');
    });

    it('prevents occupied -> available transition', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const occupiedRoom = overview.body.rooms.find((r: { housekeepingStatus: string }) => r.housekeepingStatus === 'occupied');
      expect(occupiedRoom).toBeDefined();

      const updateRes = await request(app)
        .patch(`/api/staff/rooms/${occupiedRoom._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ housekeepingStatus: 'available' });
      expect(updateRes.status).toBe(400);
      expect(updateRes.body.error).toContain('Occupied rooms cannot be marked available directly');
    });

    it('prevents invalid status transitions', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const cleaningRoom = overview.body.rooms.find((r: { housekeepingStatus: string }) => r.housekeepingStatus === 'cleaning');
      expect(cleaningRoom).toBeDefined();

      // cleaning -> occupied is not a valid transition
      const updateRes = await request(app)
        .patch(`/api/staff/rooms/${cleaningRoom._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ housekeepingStatus: 'occupied' });
      expect(updateRes.status).toBe(400);
      expect(updateRes.body.error).toContain('Invalid room status transition');
    });

    it('allows valid transitions: dirty -> cleaning -> available', async () => {
      // Get fresh overview to ensure room state is reset
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      // Find a dirty room (seed data has room 202 as dirty)
      let dirtyRoom = overview.body.rooms.find((r: { housekeepingStatus: string; roomNumber: string }) => r.housekeepingStatus === 'dirty' && r.roomNumber === '202');
      if (!dirtyRoom) {
        dirtyRoom = overview.body.rooms.find((r: { housekeepingStatus: string }) => r.housekeepingStatus === 'dirty');
      }
      expect(dirtyRoom).toBeDefined();

      // dirty -> cleaning
      const cleaningRes = await request(app)
        .patch(`/api/staff/rooms/${dirtyRoom._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ housekeepingStatus: 'cleaning' });
      expect(cleaningRes.status).toBe(200);
      expect(cleaningRes.body.room.housekeepingStatus).toBe('cleaning');

      // cleaning -> available
      await finishItems(dirtyRoom._id);
      const availableRes = await request(app)
        .patch(`/api/staff/rooms/${dirtyRoom._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ housekeepingStatus: 'available' });
      expect(availableRes.status).toBe(200);
      expect(availableRes.body.room.housekeepingStatus).toBe('available');

      // Reset room back to dirty for subsequent tests
      await request(app)
        .patch(`/api/staff/rooms/${dirtyRoom._id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ housekeepingStatus: 'dirty' });
    });

    it('allows valid transitions: available -> maintenance -> available', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      const availableRoom = overview.body.rooms.find((r: { housekeepingStatus: string }) => r.housekeepingStatus === 'available');
      expect(availableRoom).toBeDefined();

      // available -> maintenance
      const maintRes = await request(app)
        .patch(`/api/staff/rooms/${availableRoom._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ housekeepingStatus: 'maintenance' });
      expect(maintRes.status).toBe(200);
      expect(maintRes.body.room.housekeepingStatus).toBe('maintenance');

      // maintenance -> available
      const availableRes = await request(app)
        .patch(`/api/staff/rooms/${availableRoom._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ housekeepingStatus: 'available' });
      expect(availableRes.status).toBe(200);
      expect(availableRes.body.room.housekeepingStatus).toBe('available');
    });

    it('enforces resort scope for staff users on room updates', async () => {
      // Get a room from a different resort (zermatt)
      const resortsRes = await request(app).get('/api/resorts');
      const zermatt = resortsRes.body.resorts.find((r: { slug: string }) => r.slug === 'alpenhaus-solitude-sanctuary');
      expect(zermatt).toBeDefined();

      const overview = await request(app)
        .get('/api/staff/overview')
        .query({ resortId: zermatt._id })
        .set('Authorization', `Bearer ${adminToken}`); // Admin can see all resorts
      expect(overview.status).toBe(200);

      const zermattRoom = overview.body.rooms[0];
      expect(zermattRoom).toBeDefined();

      // Staff user (assigned to maldives) cannot update zermatt room
      const updateRes = await request(app)
        .patch(`/api/staff/rooms/${zermattRoom._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ housekeepingStatus: 'cleaning' });
      expect(updateRes.status).toBe(403);
      expect(updateRes.body.error).toContain('Cannot modify rooms outside your assigned resort');
    });

    it('allows admin to update rooms across resorts', async () => {
      const resortsRes = await request(app).get('/api/resorts');
      const zermatt = resortsRes.body.resorts.find((r: { slug: string }) => r.slug === 'alpenhaus-solitude-sanctuary');
      expect(zermatt).toBeDefined();

      const overview = await request(app)
        .get('/api/staff/overview')
        .query({ resortId: zermatt._id })
        .set('Authorization', `Bearer ${adminToken}`);
      expect(overview.status).toBe(200);

      // Use an available room (room 402 or 501) which can transition to cleaning via maintenance
      // or use available -> maintenance transition
      const availableRoom = overview.body.rooms.find((r: { housekeepingStatus: string }) => r.housekeepingStatus === 'available');
      expect(availableRoom).toBeDefined();

      // Admin can update any room - available -> maintenance is valid
      const updateRes = await request(app)
        .patch(`/api/staff/rooms/${availableRoom._id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ housekeepingStatus: 'maintenance' });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.room.housekeepingStatus).toBe('maintenance');
    });

    it('audit logs room status updates with notes', async () => {
      const overview = await request(app)
        .get('/api/staff/overview')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(overview.status).toBe(200);

      // Find the specific dirty room from seed data (room 202)
      let dirtyRoom = overview.body.rooms.find((r: { housekeepingStatus: string; roomNumber: string }) => r.housekeepingStatus === 'dirty' && r.roomNumber === '202');
      if (!dirtyRoom) {
        dirtyRoom = overview.body.rooms.find((r: { housekeepingStatus: string }) => r.housekeepingStatus === 'dirty');
      }
      expect(dirtyRoom).toBeDefined();

      await request(app)
        .patch(`/api/staff/rooms/${dirtyRoom._id}/status`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ housekeepingStatus: 'cleaning', notes: 'Test notes for audit' });

      const auditRes = await request(app)
        .get('/api/admin/overview')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(auditRes.status).toBe(200);

      const log = auditRes.body.auditLogs.find(
        (l: { action: string; entityId: string }) =>
          l.action === 'ROOM_STATUS_UPDATED' && l.entityId === dirtyRoom._id
      );
      expect(log).toBeDefined();
      expect(log.details).toContain('cleaning');
      expect(log.details).toContain('Test notes for audit');
    });
  });
});
