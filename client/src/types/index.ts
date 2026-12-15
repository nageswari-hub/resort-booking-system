export type UserRole = 'guest' | 'staff' | 'manager' | 'admin';

export interface User {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  assignedResortId: string | null;
  phone?: string;
}

export interface Resort {
  _id: string;
  name: string;
  slug: string;
  location: string;
  country: string;
  contactEmail?: string;
  contactPhone?: string;
  tagline: string;
  description: string;
  heroImage: string;
  gallery: string[];
  amenities: string[];
  checkInTime: string;
  checkOutTime: string;
  rating: number;
  status: 'active' | 'maintenance' | 'archived';
  startingPrice?: number;
  maxGuests?: number;
  roomTypesCount?: number;
}

export interface PricingBreakdown {
  baseNightlyRate: number;
  adjustedNightlyRate: number;
  nights: number;
  roomSubtotal: number;
  addOnsTotal: number;
  taxes: number;
  totalAmount: number;
  appliedRuleTitles: string[];
}

export interface RoomType {
  _id: string;
  resortId: string;
  name: string;
  category: 'suite' | 'villa' | 'cabana' | 'penthouse';
  description: string;
  basePrice: number;
  maxGuests: number;
  sizeSqFt: number;
  bedConfig: string;
  amenities: string[];
  accessibilityFeatures?: string[];
  images: string[];
  active?: boolean;
  availableCount?: number | null;
  meetsGuestCount?: boolean;
  pricingPreview?: PricingBreakdown | null;
}

export interface AddOnOption {
  code: string;
  name: string;
  price: number;
}

export interface Booking {
  _id: string;
  bookingCode: string;
  resortId: {
    _id: string;
    name: string;
    slug?: string;
    location?: string;
    country?: string;
    heroImage?: string;
    checkInTime?: string;
    checkOutTime?: string;
  };
  roomTypeId: {
    _id: string;
    name: string;
    category: string;
    images?: string[];
  };
  roomId: {
    _id: string;
    roomNumber: string;
    floor?: number;
    housekeepingStatus?: string;
  };
  guestId:
    | string
    | {
        _id: string;
        fullName: string;
        email: string;
        phone?: string;
      };
  checkIn: string;
  checkOut: string;
  guestsCount: number;
  nights: number;
  addOns: Array<{ code: string; name: string; price: number; quantity: number }>;
  pricingBreakdown: PricingBreakdown;
  status: 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled';
  paymentStatus: 'paid' | 'pending' | 'refunded';
  specialRequests?: string;
  requestedCheckoutTime?: string;
  lateCheckoutStatus?: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface RoomUnit {
  cleaningChecklist?: string[];
  assignedTo?: string | null;
  _id: string;
  isActive?: boolean;
  resortId: string | { _id: string; name: string };
  roomTypeId: { _id: string; name: string; category: string; basePrice?: number; maxGuests?: number };
  roomNumber: string;
  floor: number;
  housekeepingStatus: 'available' | 'occupied' | 'dirty' | 'cleaning' | 'maintenance';
  isActive?: boolean;
  notes?: string;
}

export interface ServiceRequestItem {
  activity?: Array<{ createdAt: string; actor: string | null; description: string }>;
  _id: string;
  resortId?: { _id: string; name: string };
  bookingId?: { _id: string; bookingCode: string };
  roomId?: { _id: string; roomNumber: string };
  guestId?: { _id: string; fullName: string; email: string };
  assignedTo?: { _id: string; fullName: string; email: string } | null;
  category: 'housekeeping' | 'concierge' | 'dining' | 'spa' | 'maintenance';
  title: string;
  notes: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'open' | 'in_progress' | 'resolved';
  createdAt: string;
}

export interface PricingRuleItem {
  _id: string;
  resortId: string;
  roomTypeId?: { _id: string; name: string } | null;
  title: string;
  startDate: string;
  endDate: string;
  multiplier: number;
  fixedAdjustment: number;
  active: boolean;
}

export interface AuditLogItem {
  _id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}
