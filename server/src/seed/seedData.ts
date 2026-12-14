import bcrypt from 'bcryptjs';
import { Resort } from '../models/Resort.js';
import { RoomType } from '../models/RoomType.js';
import { Room } from '../models/Room.js';
import { User } from '../models/User.js';
import { PricingRule } from '../models/PricingRule.js';
import { Booking } from '../models/Booking.js';
import { ServiceRequest } from '../models/ServiceRequest.js';
import { AuditLog } from '../models/AuditLog.js';

function addDays(base: Date, days: number): Date {
  const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + days, 12, 0, 0));
  return d;
}

export async function seedDatabase(forceReset = false): Promise<{ seeded: boolean }> {
  const existingResorts = await Resort.countDocuments();
  if (existingResorts > 0 && !forceReset) {
    return { seeded: false };
  }

  if (forceReset) {
    await Promise.all([
      AuditLog.deleteMany({}),
      ServiceRequest.deleteMany({}),
      Booking.deleteMany({}),
      PricingRule.deleteMany({}),
      Room.deleteMany({}),
      RoomType.deleteMany({}),
      Resort.deleteMany({}),
      User.deleteMany({}),
    ]);
  }

  const resorts = await Resort.insertMany([
    {
      name: 'Aurelia Coral Cove',
      slug: 'aurelia-coral-cove',
      location: 'Baa Atoll',
      country: 'Maldives',
      tagline: 'Overwater sanctuaries suspended above a protected UNESCO biosphere lagoon.',
      description:
        'Aurelia Coral Cove blends Maldivian craftsmanship with quiet architectural minimalism. Guests arrive via private seaplane to turquoise waters, bioluminescent reefs, and dedicated island hosts.',
      heroImage:
        'https://images.unsplash.com/photo-1573843981267-be1999ff37cd?auto=format&fit=crop&w=1400&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=1200&q=80',
        'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80',
      ],
      amenities: [
        'Overwater Spa Pavilion',
        'Private Seaplane Transfers',
        'Submerged Wine Cellar',
        'Coral Reef Observatory',
        'Infinity Horizon Pool',
        '24/7 Butler Service',
      ],
      checkInTime: '14:00',
      checkOutTime: '12:00',
      rating: 4.9,
      status: 'active',
    },
    {
      name: 'Alpenhaus Solitude Sanctuary',
      slug: 'alpenhaus-solitude-sanctuary',
      location: 'Zermatt',
      country: 'Switzerland',
      tagline: 'Timber-and-stone alpine chalets with unobstructed Matterhorn panoramas.',
      description:
        'Perched high above Zermatt Village, Alpenhaus pairs ski-in/ski-out powder access with thermal cedar hydrotherapy pools and Michelin-starred mountain gastronomy.',
      heroImage:
        'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1400&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1519823551278-64ac92734fb1?auto=format&fit=crop&w=1200&q=80',
      ],
      amenities: [
        'Thermal Cedar Spa',
        'Ski-In / Ski-Out Concierge',
        'Private Hearth Lounge',
        'Heated Outdoor Infinity Pool',
        'Helipad Access',
      ],
      checkInTime: '15:00',
      checkOutTime: '11:00',
      rating: 4.8,
      status: 'active',
    },
    {
      name: 'Vela Vista Cliffside Resort',
      slug: 'vela-vista-cliffside',
      location: 'Ravello, Amalfi Coast',
      country: 'Italy',
      tagline: 'Limestone terraces and citrus groves overlooking the Tyrrhenian Sea.',
      description:
        'Carved into dramatic coastal cliffs, Vela Vista offers sun-drenched Mediterranean suites, private Riva yacht charters, and al-fresco dining under ancient pergola vines.',
      heroImage:
        'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1400&q=80',
      gallery: [
        'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1200&q=80',
      ],
      amenities: [
        'Private Riva Yacht Berth',
        'Cliffside Saltwater Pool',
        'Lemon Grove Dining',
        'Mediterranean Wellness Vault',
      ],
      checkInTime: '15:00',
      checkOutTime: '11:00',
      rating: 4.9,
      status: 'active',
    },
  ]);

  const [maldives, zermatt, amalfi] = resorts;

  const roomTypes = await RoomType.insertMany([
    {
      resortId: maldives._id,
      name: 'Lagoon Overwater Villa',
      category: 'villa',
      description:
        'Glass-floored lounge deck with private plunge pool and direct ladder access into the turquoise coral lagoon.',
      basePrice: 890,
      maxGuests: 3,
      sizeSqFt: 1450,
      bedConfig: '1 California King Bed',
      amenities: ['Private Infinity Plunge Pool', 'Glass Floor Lounge', 'Outdoor Rain Shower', 'Sunset Deck'],
      images: ['https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1200&q=80'],
    },
    {
      resortId: maldives._id,
      name: 'Beachfront Horizon Cabana',
      category: 'cabana',
      description: 'Steps from powder-white sand with shaded daybed pavilion and open-air garden courtyard.',
      basePrice: 620,
      maxGuests: 2,
      sizeSqFt: 980,
      bedConfig: '1 King Canopy Bed',
      amenities: ['Direct Beach Access', 'Private Garden Courtyard', 'Espresso Bar'],
      images: ['https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=1200&q=80'],
    },
    {
      resortId: maldives._id,
      name: 'Two-Bedroom Ocean Residence',
      category: 'penthouse',
      description: 'Expansive sunset-facing residence with dedicated private chef kitchen and dual plunge pools.',
      basePrice: 1650,
      maxGuests: 6,
      sizeSqFt: 2800,
      bedConfig: '2 King Beds + 2 Daybeds',
      amenities: ['Dual Plunge Pools', 'Private Dining Deck', 'Dedicated Island Host'],
      images: ['https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1200&q=80'],
    },
    {
      resortId: zermatt._id,
      name: 'Matterhorn Panorama Suite',
      category: 'suite',
      description: 'Floor-to-ceiling alpine views with wood-burning limestone fireplace and private soaking tub.',
      basePrice: 740,
      maxGuests: 2,
      sizeSqFt: 880,
      bedConfig: '1 King Bed',
      amenities: ['Wood Fireplace', 'Heated Balcony', 'Private Ski Locker'],
      images: ['https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=80'],
    },
    {
      resortId: zermatt._id,
      name: 'Timber & Stone Chalet Villa',
      category: 'villa',
      description: 'Multi-level private chalet featuring cedar sauna, wine cellar, and heated panoramic terrace.',
      basePrice: 1380,
      maxGuests: 5,
      sizeSqFt: 2100,
      bedConfig: '2 King Beds + Bunk Alcove',
      amenities: ['Private Cedar Sauna', 'Chalet Butler', 'Wine Cave'],
      images: ['https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=1200&q=80'],
    },
    {
      resortId: amalfi._id,
      name: 'Tyrrhenian Terrace Suite',
      category: 'suite',
      description: 'Hand-painted Vietri tile floors opening onto a fragrant lemon terrace above the sea.',
      basePrice: 780,
      maxGuests: 3,
      sizeSqFt: 940,
      bedConfig: '1 King Bed',
      amenities: ['Private Sea Terrace', 'Marble Soaking Tub', 'Complimentary Aperitivo'],
      images: ['https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1200&q=80'],
    },
    {
      resortId: amalfi._id,
      name: 'Cliffside Belvedere Penthouse',
      category: 'penthouse',
      description: 'Panoramic coastal sanctuary with heated plunge pool and private pergola dining.',
      basePrice: 1490,
      maxGuests: 4,
      sizeSqFt: 1900,
      bedConfig: '2 King Beds',
      amenities: ['Heated Cliff Pool', 'Private Pergola', 'Riva Transfer Included'],
      images: ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80'],
    },
  ]);

  const [malVilla, malCabana, malRes, zerSuite, zerVilla, amaSuite, amaPent] = roomTypes;

  const rooms = await Room.insertMany([
    { resortId: maldives._id, roomTypeId: malVilla._id, roomNumber: '101', floor: 1, housekeepingStatus: 'occupied' },
    { resortId: maldives._id, roomTypeId: malVilla._id, roomNumber: '102', floor: 1, housekeepingStatus: 'available' },
    { resortId: maldives._id, roomTypeId: malVilla._id, roomNumber: '103', floor: 1, housekeepingStatus: 'cleaning' },
    { resortId: maldives._id, roomTypeId: malCabana._id, roomNumber: '201', floor: 1, housekeepingStatus: 'available' },
    { resortId: maldives._id, roomTypeId: malCabana._id, roomNumber: '202', floor: 1, housekeepingStatus: 'dirty' },
    { resortId: maldives._id, roomTypeId: malRes._id, roomNumber: '301', floor: 2, housekeepingStatus: 'available' },

    { resortId: zermatt._id, roomTypeId: zerSuite._id, roomNumber: '401', floor: 4, housekeepingStatus: 'occupied' },
    { resortId: zermatt._id, roomTypeId: zerSuite._id, roomNumber: '402', floor: 4, housekeepingStatus: 'available' },
    { resortId: zermatt._id, roomTypeId: zerVilla._id, roomNumber: '501', floor: 5, housekeepingStatus: 'available' },

    { resortId: amalfi._id, roomTypeId: amaSuite._id, roomNumber: '601', floor: 2, housekeepingStatus: 'available' },
    { resortId: amalfi._id, roomTypeId: amaSuite._id, roomNumber: '602', floor: 2, housekeepingStatus: 'available' },
    { resortId: amalfi._id, roomTypeId: amaPent._id, roomNumber: '701', floor: 3, housekeepingStatus: 'available' },
  ]);

  const passwordHash = await bcrypt.hash('Password123!', 10);
  const users = await User.insertMany([
    {
      fullName: 'Elena Vance',
      email: 'guest@aurelia.com',
      passwordHash,
      role: 'guest',
      phone: '+1 415 555 0192',
    },
    {
      fullName: 'Marcus Reid',
      email: 'staff@aurelia.com',
      passwordHash,
      role: 'staff',
      assignedResortId: maldives._id,
      phone: '+960 555 0144',
    },
    {
      fullName: 'Sarah Chen',
      email: 'staff2@aurelia.com',
      passwordHash,
      role: 'staff',
      assignedResortId: maldives._id,
      phone: '+960 555 0145',
    },
    {
      fullName: 'Sophia Laurent',
      email: 'manager@aurelia.com',
      passwordHash,
      role: 'manager',
      assignedResortId: maldives._id,
      phone: '+960 555 0188',
    },
    {
      fullName: 'Julian Mercer',
      email: 'admin@aurelia.com',
      passwordHash,
      role: 'admin',
      assignedResortId: null,
      phone: '+41 44 555 0100',
    },
  ]);

  const [guestUser, staffUser, staffUser2, managerUser, adminUser] = users;
  const now = new Date();

  await PricingRule.insertMany([
    {
      resortId: maldives._id,
      roomTypeId: null,
      title: 'Festive Season Peak Premium',
      startDate: addDays(now, -2),
      endDate: addDays(now, 45),
      multiplier: 1.2,
      fixedAdjustment: 0,
      active: true,
    },
    {
      resortId: zermatt._id,
      roomTypeId: zerSuite._id,
      title: 'Alpine Powder Weekend Uplift',
      startDate: addDays(now, 0),
      endDate: addDays(now, 60),
      multiplier: 1.15,
      fixedAdjustment: 35,
      active: true,
    },
  ]);

  const createdBookings = await Booking.insertMany([
    {
      bookingCode: 'AUR-90421A',
      resortId: maldives._id,
      roomTypeId: malVilla._id,
      roomId: rooms[0]._id,
      guestId: guestUser._id,
      checkIn: addDays(now, -1),
      checkOut: addDays(now, 3),
      guestsCount: 2,
      nights: 4,
      addOns: [{ code: 'SPA_RITUAL', name: 'Couples Coastal Spa Ritual', price: 180, quantity: 1 }],
      pricingBreakdown: {
        baseNightlyRate: 890,
        adjustedNightlyRate: 1068,
        nights: 4,
        roomSubtotal: 4272,
        addOnsTotal: 180,
        taxes: 534.24,
        totalAmount: 4986.24,
        appliedRuleTitles: ['Festive Season Peak Premium'],
      },
      status: 'checked_in',
      paymentStatus: 'paid',
      specialRequests: 'Hypoallergenic pillows and evening sunset champagne.',
      checkedInAt: addDays(now, -1),
    },
    {
      bookingCode: 'AUR-77102B',
      resortId: maldives._id,
      roomTypeId: malCabana._id,
      roomId: rooms[3]._id,
      guestId: guestUser._id,
      checkIn: addDays(now, 0),
      checkOut: addDays(now, 4),
      guestsCount: 2,
      nights: 4,
      addOns: [{ code: 'AIRPORT_TRANSFER', name: 'Private Chauffeur Airport Transfer', price: 95, quantity: 1 }],
      pricingBreakdown: {
        baseNightlyRate: 620,
        adjustedNightlyRate: 744,
        nights: 4,
        roomSubtotal: 2976,
        addOnsTotal: 95,
        taxes: 368.52,
        totalAmount: 3439.52,
        appliedRuleTitles: ['Festive Season Peak Premium'],
      },
      status: 'confirmed',
      paymentStatus: 'paid',
      specialRequests: 'Arriving via afternoon seaplane transfer.',
    },
    {
      bookingCode: 'AUR-55210C',
      resortId: zermatt._id,
      roomTypeId: zerSuite._id,
      roomId: rooms[6]._id,
      guestId: guestUser._id,
      checkIn: addDays(now, -2),
      checkOut: addDays(now, 2),
      guestsCount: 2,
      nights: 4,
      addOns: [],
      pricingBreakdown: {
        baseNightlyRate: 740,
        adjustedNightlyRate: 886,
        nights: 4,
        roomSubtotal: 3544,
        addOnsTotal: 0,
        taxes: 425.28,
        totalAmount: 3969.28,
        appliedRuleTitles: ['Alpine Powder Weekend Uplift'],
      },
      status: 'checked_in',
      paymentStatus: 'paid',
      checkedInAt: addDays(now, -2),
    },
    {
      bookingCode: 'AUR-31984D',
      resortId: amalfi._id,
      roomTypeId: amaSuite._id,
      roomId: rooms[9]._id,
      guestId: guestUser._id,
      checkIn: addDays(now, -10),
      checkOut: addDays(now, -7),
      guestsCount: 2,
      nights: 3,
      addOns: [{ code: 'SUNSET_DINING', name: 'Private Beachfront Sunset Tasting', price: 150, quantity: 1 }],
      pricingBreakdown: {
        baseNightlyRate: 780,
        adjustedNightlyRate: 780,
        nights: 3,
        roomSubtotal: 2340,
        addOnsTotal: 150,
        taxes: 298.8,
        totalAmount: 2788.8,
        appliedRuleTitles: [],
      },
      status: 'checked_out',
      paymentStatus: 'paid',
      checkedInAt: addDays(now, -10),
      checkedOutAt: addDays(now, -7),
    },
  ]);

  await ServiceRequest.insertMany([
    {
      resortId: maldives._id,
      bookingId: createdBookings[0]._id,
      roomId: rooms[0]._id,
      guestId: guestUser._id,
      category: 'spa',
      title: 'Reserve sunset couples massage at 17:30',
      notes: 'Prefer overwater pavilion #2 if available.',
      priority: 'high',
      status: 'open',
    },
    {
      resortId: maldives._id,
      bookingId: createdBookings[0]._id,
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

  await AuditLog.insertMany([
    {
      actorId: adminUser._id,
      actorEmail: adminUser.email,
      actorRole: adminUser.role,
      action: 'SYSTEM_SEEDED',
      entityType: 'Platform',
      entityId: 'bootstrap',
      details: 'Initialized 3 luxury resorts, 12 room units, 4 role accounts, and sample bookings.',
    },
    {
      actorId: managerUser._id,
      actorEmail: managerUser.email,
      actorRole: managerUser.role,
      action: 'PRICING_RULE_CREATED',
      entityType: 'PricingRule',
      entityId: maldives._id.toString(),
      details: 'Activated Festive Season Peak Premium (1.2x)',
    },
  ]);

  return { seeded: true };
}

export async function seedDatabaseIfEmpty() {
  return seedDatabase(false);
}
