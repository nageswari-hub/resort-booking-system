import mongoose, { Types } from 'mongoose';
import { Booking } from '../models/Booking.js';
import { Room } from '../models/Room.js';
import { ServiceRequest } from '../models/ServiceRequest.js';

export async function getResortAnalytics(resortId?: string) {
  const matchStage: Record<string, unknown> = {};
  if (resortId && mongoose.Types.ObjectId.isValid(resortId)) {
    matchStage.resortId = new Types.ObjectId(resortId);
  }

  const [roomStats, bookingAgg, categoryAgg, statusAgg, openTickets] = await Promise.all([
    Room.aggregate([
      { $match: { ...matchStage, isActive: true } },
      {
        $group: {
          _id: '$housekeepingStatus',
          count: { $sum: 1 },
        },
      },
    ]),
    Booking.aggregate([
      { $match: { ...matchStage, status: { $ne: 'cancelled' } } },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: '$pricingBreakdown.totalAmount' },
          roomRevenue: { $sum: '$pricingBreakdown.roomSubtotal' },
          addOnsRevenue: { $sum: '$pricingBreakdown.addOnsTotal' },
          totalBookings: { $sum: 1 },
          totalNightsSold: { $sum: '$nights' },
          avgBookingValue: { $avg: '$pricingBreakdown.totalAmount' },
        },
      },
    ]),
    Booking.aggregate([
      { $match: { ...matchStage, status: { $ne: 'cancelled' } } },
      {
        $lookup: {
          from: 'roomtypes',
          localField: 'roomTypeId',
          foreignField: '_id',
          as: 'roomType',
        },
      },
      { $unwind: '$roomType' },
      {
        $group: {
          _id: '$roomType.name',
          category: { $first: '$roomType.category' },
          revenue: { $sum: '$pricingBreakdown.totalAmount' },
          bookings: { $sum: 1 },
          nights: { $sum: '$nights' },
        },
      },
      { $sort: { revenue: -1 } },
    ]),
    Booking.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          revenue: { $sum: '$pricingBreakdown.totalAmount' },
        },
      },
    ]),
    ServiceRequest.countDocuments({
      ...matchStage,
      status: { $in: ['open', 'in_progress'] },
    }),
  ]);

  const roomCountByStatus: Record<string, number> = {
    available: 0,
    occupied: 0,
    dirty: 0,
    cleaning: 0,
    maintenance: 0,
  };
  let totalRooms = 0;
  for (const r of roomStats) {
    roomCountByStatus[r._id] = r.count;
    totalRooms += r.count;
  }

  const summary = bookingAgg[0] || {
    totalRevenue: 0,
    roomRevenue: 0,
    addOnsRevenue: 0,
    totalBookings: 0,
    totalNightsSold: 0,
    avgBookingValue: 0,
  };

  // Compute occupancy using active checked_in + confirmed overlapping today OR occupied rooms
  const now = new Date();
  const activeTodayCount = await Booking.countDocuments({
    ...matchStage,
    status: { $in: ['checked_in', 'confirmed'] },
    checkIn: { $lte: now },
    checkOut: { $gt: now },
  });

  const effectiveOccupied = Math.max(roomCountByStatus.occupied, activeTodayCount);
  const occupancyRate = totalRooms > 0 ? Math.min(100, Math.round((effectiveOccupied / totalRooms) * 100)) : 0;
  const adr =
    summary.totalNightsSold > 0
      ? Math.round((summary.roomRevenue / summary.totalNightsSold) * 100) / 100
      : 0;
  const revPar = Math.round(((adr * occupancyRate) / 100) * 100) / 100;

  return {
    kpis: {
      totalRooms,
      occupancyRate,
      adr,
      revPar,
      totalRevenue: Math.round(summary.totalRevenue * 100) / 100,
      roomRevenue: Math.round(summary.roomRevenue * 100) / 100,
      addOnsRevenue: Math.round(summary.addOnsRevenue * 100) / 100,
      totalBookings: summary.totalBookings,
      totalNightsSold: summary.totalNightsSold,
      openServiceTickets: openTickets,
    },
    roomCountByStatus,
    revenueByCategory: categoryAgg,
    bookingStatusBreakdown: statusAgg,
  };
}
