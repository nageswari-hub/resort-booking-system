import { useEffect, useState } from 'react';
import {
  BarChart3,
  BedDouble,
  DollarSign,
  Image as ImageIcon,
  Pencil,
  Percent,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { AmenitiesSelector, getAmenityIcon } from '../components/AmenitiesSelector';
import { AccessibilityFeaturesSelector } from '../components/AccessibilityFeaturesSelector';
import { ManagerSidebar, SidebarItem } from '../components/ManagerSidebar';
import { AvailabilityHeatmap } from '../components/AvailabilityHeatmap';
import { CancellationAnalytics } from '../components/CancellationAnalytics';
import { RevenueTrends } from '../components/RevenueTrends';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../lib/api';
import { formatCurrencyExact, formatDateShort, toDateInputValue } from '../lib/format';
import { PricingRuleItem, RoomType, RoomUnit } from '../types';

interface CategoryInventoryItem {
  roomTypeId: string;
  name: string;
  category: 'suite' | 'villa' | 'cabana' | 'penthouse';
  basePrice: number;
  active: boolean;
  totalRooms: number;
  activeRooms: number;
  availableRooms: number;
  occupiedRooms: number;
  maintenanceRooms: number;
  inactiveRooms: number;
  occupancyPercentage: number;
}

interface ManagerResponse {
  activeResortId: string | null;
  resorts: Array<{ _id: string; name: string; location: string }>;
  analytics: {
    kpis: {
      totalRooms: number;
      occupancyRate: number;
      adr: number;
      revPar: number;
      totalRevenue: number;
      roomRevenue: number;
      addOnsRevenue: number;
      totalBookings: number;
      totalNightsSold: number;
      openServiceTickets: number;
    };
    roomCountByStatus: Record<string, number>;
    revenueByCategory: Array<{ _id: string; category: string; revenue: number; bookings: number; nights: number }>;
    bookingStatusBreakdown: Array<{ _id: string; count: number; revenue: number }>;
  };
  roomTypes: RoomType[];
  rooms: RoomUnit[];
  pricingRules: PricingRuleItem[];
  categoryInventorySummary?: CategoryInventoryItem[];
}

export function ManagerDashboard() {
  const [data, setData] = useState<ManagerResponse | null>(null);
  const [selectedResortId, setSelectedResortId] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeNavId, setActiveNavId] = useState('dashboard');
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryFilterType, setInventoryFilterType] = useState<string>('all');

  const handleSidebarSelect = (item: SidebarItem) => {
    setActiveNavId(item.id);
    if (item.targetId) {
      const el = document.getElementById(item.targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  // Pricing rule form
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleStart, setRuleStart] = useState(toDateInputValue(1));
  const [ruleEnd, setRuleEnd] = useState(toDateInputValue(15));
  const [multiplier, setMultiplier] = useState('1.15');
  const [fixedAdj, setFixedAdj] = useState('0');

  // Add room unit form
  const [newRoomNum, setNewRoomNum] = useState('');
  const [newRoomTypeId, setNewRoomTypeId] = useState('');
  const [newRoomFloor, setNewRoomFloor] = useState('2');
  const [newRoomStatus, setNewRoomStatus] = useState<'available' | 'occupied' | 'dirty' | 'cleaning' | 'maintenance'>('available');
  const [newRoomActive, setNewRoomActive] = useState(true);
  const [newRoomNotes, setNewRoomNotes] = useState('');
  const [roomSubmitting, setRoomSubmitting] = useState(false);
  const [roomError, setRoomError] = useState('');
  const [roomSuccess, setRoomSuccess] = useState('');

  // Create room category form
  const [catName, setCatName] = useState('');
  const [catType, setCatType] = useState<'suite' | 'villa' | 'cabana' | 'penthouse'>('suite');
  const [catDescription, setCatDescription] = useState('');
  const [catMaxGuests, setCatMaxGuests] = useState('2');
  const [catBasePrice, setCatBasePrice] = useState('250');
  const [catAmenities, setCatAmenities] = useState<string[]>([]);
  const [catAccessibilityFeatures, setCatAccessibilityFeatures] = useState<string[]>([]);
  const [catImageUrl, setCatImageUrl] = useState('');
  const [catImageFile, setCatImageFile] = useState<{ mimeType: string; dataBase64: string; preview: string } | null>(null);
  const [catActive, setCatActive] = useState(true);
  const [catSubmitting, setCatSubmitting] = useState(false);
  const [catError, setCatError] = useState('');
  const [catSuccess, setCatSuccess] = useState('');

  // Edit room category modal
  const [editingRoomType, setEditingRoomType] = useState<RoomType | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<'suite' | 'villa' | 'cabana' | 'penthouse'>('suite');
  const [editDescription, setEditDescription] = useState('');
  const [editMaxGuests, setEditMaxGuests] = useState('2');
  const [editBasePrice, setEditBasePrice] = useState('250');
  const [editAmenities, setEditAmenities] = useState<string[]>([]);
  const [editAccessibilityFeatures, setEditAccessibilityFeatures] = useState<string[]>([]);
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState('');
  const [editImageLoading, setEditImageLoading] = useState(false);

  // Edit physical room modal
  const [editingRoom, setEditingRoom] = useState<RoomUnit | null>(null);
  const [editRoomNumber, setEditRoomNumber] = useState('');
  const [editRoomFloor, setEditRoomFloor] = useState('1');
  const [editRoomTypeId, setEditRoomTypeId] = useState('');
  const [editRoomStatus, setEditRoomStatus] = useState<'available' | 'occupied' | 'dirty' | 'cleaning' | 'maintenance'>('available');
  const [editRoomActive, setEditRoomActive] = useState(true);
  const [editRoomNotes, setEditRoomNotes] = useState('');
  const [editRoomSubmitting, setEditRoomSubmitting] = useState(false);
  const [editRoomError, setEditRoomError] = useState('');

  const loadAnalytics = async (resortId = selectedResortId) => {
    setLoading(true);
    try {
      const qs = resortId ? `?resortId=${resortId}` : '';
      const res = await apiRequest<ManagerResponse>(`/manager/analytics${qs}`);
      setData(res);
      if (!selectedResortId && res.activeResortId) {
        setSelectedResortId(res.activeResortId);
      }
      if (res.roomTypes.length > 0 && !newRoomTypeId) {
        setNewRoomTypeId(res.roomTypes[0]._id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetResort = selectedResortId || data?.resorts[0]?._id;
    if (!targetResort) return;

    await apiRequest('/manager/pricing-rules', {
      method: 'POST',
      body: JSON.stringify({
        resortId: targetResort,
        title: ruleTitle,
        startDate: ruleStart,
        endDate: ruleEnd,
        multiplier: Number(multiplier),
        fixedAdjustment: Number(fixedAdj),
      }),
    });
    setRuleTitle('');
    await loadAnalytics(selectedResortId);
  };

  const handleCreateRoomCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCatError('');
    setCatSuccess('');

    const targetResort = selectedResortId || data?.resorts[0]?._id;
    if (!targetResort) {
      setCatError('Please select a resort first.');
      return;
    }

    const trimmedName = catName.trim();
    const trimmedDesc = catDescription.trim();
    const parsedPrice = Number(catBasePrice);
    const parsedGuests = Number(catMaxGuests);

    if (trimmedName.length < 2) {
      setCatError('Category name must be at least 2 characters.');
      return;
    }
    if (trimmedDesc.length < 10) {
      setCatError('Description must be at least 10 characters.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 50) {
      setCatError('Base price per night must be at least $50.');
      return;
    }
    if (!Number.isInteger(parsedGuests) || parsedGuests < 1 || parsedGuests > 12) {
      setCatError('Maximum guest capacity must be a whole number between 1 and 12.');
      return;
    }
    if (catImageUrl.trim()) {
      try {
        new URL(catImageUrl.trim());
      } catch {
        setCatError('Please enter a valid image URL.');
        return;
      }
    }

    const amenitiesList = catAmenities;

    setCatSubmitting(true);
    try {
      const created = await apiRequest<{ roomType: RoomType }>('/manager/room-types', {
        method: 'POST',
        body: JSON.stringify({
          resortId: targetResort,
          name: trimmedName,
          category: catType,
          description: trimmedDesc,
          maxGuests: parsedGuests,
          basePrice: parsedPrice,
          amenities: amenitiesList,
          accessibilityFeatures: catAccessibilityFeatures,
          imageUrl: catImageUrl.trim() || undefined,
          active: catActive,
        }),
      });
      if (catImageFile) {
        await apiRequest(`/manager/room-types/${created.roomType._id}/image`, {
          method: 'POST',
          body: JSON.stringify({
            mimeType: catImageFile.mimeType,
            dataBase64: catImageFile.dataBase64,
          }),
        });
      }
      setCatName('');
      setCatType('suite');
      setCatDescription('');
      setCatMaxGuests('2');
      setCatBasePrice('250');
      setCatAmenities([]);
      setCatAccessibilityFeatures([]);
      setCatImageUrl('');
      setCatImageFile(null);
      setCatActive(true);
      setCatSuccess(`Room category "${trimmedName}" created.`);
      await loadAnalytics(selectedResortId);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Failed to create room category.');
    } finally {
      setCatSubmitting(false);
    }
  };

  const readValidatedImageFile = (file: File): Promise<{ mimeType: string; dataBase64: string; preview: string }> => {
    return new Promise((resolve, reject) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (!allowed.includes(file.type)) {
        reject(new Error('Invalid file type. Please upload a JPEG, PNG, or WebP image.'));
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        reject(new Error('Image size must be 5MB or less.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        resolve({ mimeType: file.type, dataBase64: result, preview: result });
      };
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });
  };

  const handleCreateImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCatError('');
    try {
      const parsed = await readValidatedImageFile(file);
      setCatImageFile(parsed);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : 'Invalid image file.');
    }
  };

  const handleEditImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingRoomType) return;
    setEditError('');
    setEditImageLoading(true);
    try {
      const parsed = await readValidatedImageFile(file);
      const res = await apiRequest<{ roomType: RoomType; imageUrl: string }>(
        `/manager/room-types/${editingRoomType._id}/image`,
        {
          method: 'POST',
          body: JSON.stringify({
            mimeType: parsed.mimeType,
            dataBase64: parsed.dataBase64,
          }),
        }
      );
      setEditingRoomType(res.roomType);
      setEditImageUrl(res.imageUrl);
      await loadAnalytics(selectedResortId);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setEditImageLoading(false);
    }
  };

  const handleRemoveEditImage = async () => {
    if (!editingRoomType) return;
    setEditError('');
    setEditImageLoading(true);
    try {
      const res = await apiRequest<{ roomType: RoomType }>(
        `/manager/room-types/${editingRoomType._id}/image`,
        { method: 'DELETE' }
      );
      setEditingRoomType(res.roomType);
      setEditImageUrl('');
      await loadAnalytics(selectedResortId);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to remove image.');
    } finally {
      setEditImageLoading(false);
    }
  };

  const openEditModal = (rt: RoomType) => {
    setEditingRoomType(rt);
    setEditName(rt.name);
    setEditType(rt.category);
    setEditDescription(rt.description || '');
    setEditMaxGuests(String(rt.maxGuests));
    setEditBasePrice(String(rt.basePrice));
    setEditAmenities(rt.amenities || []);
    setEditAccessibilityFeatures(rt.accessibilityFeatures || []);
    setEditImageUrl(rt.images?.[0] || '');
    setEditActive(rt.active !== false);
    setEditError('');
  };

  const closeEditModal = () => {
    setEditingRoomType(null);
    setEditError('');
  };

  const handleUpdateRoomCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoomType) return;
    setEditError('');

    const trimmedName = editName.trim();
    const trimmedDesc = editDescription.trim();
    const parsedPrice = Number(editBasePrice);
    const parsedGuests = Number(editMaxGuests);

    if (trimmedName.length < 2) {
      setEditError('Category name must be at least 2 characters.');
      return;
    }
    if (trimmedDesc.length < 10) {
      setEditError('Description must be at least 10 characters.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 50) {
      setEditError('Base price per night must be at least $50.');
      return;
    }
    if (!Number.isInteger(parsedGuests) || parsedGuests < 1 || parsedGuests > 12) {
      setEditError('Maximum guest capacity must be a whole number between 1 and 12.');
      return;
    }
    if (editImageUrl.trim()) {
      try {
        new URL(editImageUrl.trim());
      } catch {
        setEditError('Please enter a valid image URL.');
        return;
      }
    }

    const amenitiesList = editAmenities;

    setEditSubmitting(true);
    try {
      await apiRequest(`/manager/room-types/${editingRoomType._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: trimmedName,
          category: editType,
          description: trimmedDesc,
          maxGuests: parsedGuests,
          basePrice: parsedPrice,
          amenities: amenitiesList,
          accessibilityFeatures: editAccessibilityFeatures,
          imageUrl: editImageUrl.trim() || undefined,
          active: editActive,
        }),
      });
      setCatSuccess(`Room category "${trimmedName}" updated.`);
      closeEditModal();
      await loadAnalytics(selectedResortId);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update room category.');
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleToggleRule = async (id: string) => {
    await apiRequest(`/manager/pricing-rules/${id}/toggle`, { method: 'PATCH' });
    await loadAnalytics(selectedResortId);
  };

  const handleBumpRate = async (rt: RoomType, delta: number) => {
    await apiRequest(`/manager/room-types/${rt._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ basePrice: Math.max(100, rt.basePrice + delta) }),
    });
    await loadAnalytics(selectedResortId);
  };

  const handleAddRoomUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetResort = selectedResortId || data?.resorts[0]?._id;
    if (!targetResort || !newRoomTypeId) return;

    await apiRequest('/manager/rooms', {
      method: 'POST',
      body: JSON.stringify({
        resortId: targetResort,
        roomTypeId: newRoomTypeId,
        roomNumber: newRoomNum,
        floor: Number(newRoomFloor),
      }),
    });
    setNewRoomNum('');
    await loadAnalytics(selectedResortId);
  };

  const kpis = data?.analytics.kpis;
  const maxCatRevenue = Math.max(
    1,
    ...(data?.analytics.revenueByCategory.map((c) => c.revenue) || [1])
  );

  return (
    <DashboardShell
      badge="Dashboard 3 • Property Manager & Revenue"
      title="Revenue Intelligence & Inventory"
      subtitle="Monitor live MongoDB Atlas aggregation metrics, room category yield, and seasonal pricing rules."
      actions={
        data?.resorts && (
          <select
            value={selectedResortId}
            onChange={(e) => {
              setSelectedResortId(e.target.value);
              loadAnalytics(e.target.value);
            }}
            className="rounded-full border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F2926]"
          >
            <option value="">Portfolio Overview (All Resorts)</option>
            {data.resorts.map((r) => (
              <option key={r._id} value={r._id}>
                {r.name} ({r.location})
              </option>
            ))}
          </select>
        )
      }
    >
      <div id="manager-top" className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <ManagerSidebar activeItemId={activeNavId} onSelectItem={handleSidebarSelect} />
        <div className="min-w-0 flex-1 w-full">
      {loading && !data ? (
        <div className="h-64 animate-pulse rounded-3xl bg-stone-200/70" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Total Revenue"
              value={formatCurrencyExact(kpis?.totalRevenue || 0)}
              subtitle={`${kpis?.totalBookings || 0} confirmed/active stays`}
              icon={<DollarSign className="h-5 w-5" />}
            />
            <KpiCard
              label="Occupancy Rate"
              value={`${kpis?.occupancyRate || 0}%`}
              subtitle={`${kpis?.totalRooms || 0} active room units`}
              icon={<Percent className="h-5 w-5" />}
              accent="gold"
            />
            <KpiCard
              label="ADR (Avg Daily Rate)"
              value={formatCurrencyExact(kpis?.adr || 0)}
              subtitle={`${kpis?.totalNightsSold || 0} room nights sold`}
              icon={<BarChart3 className="h-5 w-5" />}
              accent="slate"
            />
            <KpiCard
              label="RevPAR"
              value={formatCurrencyExact(kpis?.revPar || 0)}
              subtitle="Revenue per available room"
              icon={<Sparkles className="h-5 w-5" />}
              accent="rose"
            />
          </div>

          {/* Analytics Visual Charts */}
          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs lg:col-span-7">
              <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
                Revenue by Suite & Villa Category
              </h2>
              <p className="mt-1 text-xs text-stone-500">
                Computed live via MongoDB `$lookup` & `$group` aggregation pipeline
              </p>

              <div className="mt-6 space-y-4">
                {data?.analytics.revenueByCategory.length === 0 ? (
                  <p className="text-sm text-stone-500">No revenue records for this selection.</p>
                ) : (
                  data?.analytics.revenueByCategory.map((item) => {
                    const pct = Math.round((item.revenue / maxCatRevenue) * 100);
                    return (
                      <div key={item._id}>
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-[#0F2926]">
                            {item._id}{' '}
                            <span className="font-normal text-stone-500">
                              ({item.bookings} bookings • {item.nights} nights)
                            </span>
                          </span>
                          <span className="text-[#0F2926]">
                            {formatCurrencyExact(item.revenue)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-[#FAF8F5]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#0F2926] to-[#C59B5F]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs lg:col-span-5">
              <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
                Room Fleet & Booking Mix
              </h2>
              <div className="mt-5 grid grid-cols-2 gap-3">
                {Object.entries(data?.analytics.roomCountByStatus || {}).map(([status, count]) => (
                  <div
                    key={status}
                    className="flex items-center justify-between rounded-2xl border border-stone-100 bg-[#FAF8F5] px-3.5 py-2.5"
                  >
                    <StatusBadge status={status} />
                    <span className="text-base font-bold text-[#0F2926]">{count}</span>
                  </div>
                ))}
              </div>

              <div className="mt-6 border-t border-stone-100 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Booking Lifecycle Breakdown
                </p>
                <div className="mt-3 space-y-2">
                  {data?.analytics.bookingStatusBreakdown.map((b) => (
                    <div key={b._id} className="flex items-center justify-between text-xs">
                      <StatusBadge status={b._id} />
                      <span className="font-semibold text-stone-700">
                        {b.count} stays ({formatCurrencyExact(b.revenue)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Inventory & Pricing Rules Management */}
          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Room Categories & Units */}
            <div id="room-categories" className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
                  Room Categories & Base Rates
                </h2>
                <BedDouble className="h-5 w-5 text-[#9E7840]" />
              </div>

              <div className="mt-4 space-y-3">
                {data?.roomTypes.map((rt) => (
                  <div
                    key={rt._id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3.5"
                  >
                    <div className="flex items-center gap-3">
                      {rt.images?.[0] ? (
                        <img
                          src={rt.images[0]}
                          alt={rt.name}
                          className="h-12 w-16 rounded-xl object-cover border border-stone-200 shrink-0"
                        />
                      ) : (
                        <div className="flex h-12 w-16 items-center justify-center rounded-xl border border-stone-200 bg-stone-100 text-stone-400 shrink-0">
                          <ImageIcon className="h-5 w-5" />
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-bold text-[#0F2926]">{rt.name}</p>
                          {rt.active === false && (
                            <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
                              Inactive
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500">
                          {rt.category} • Max {rt.maxGuests} guests
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleBumpRate(rt, -25)}
                        className="rounded-full border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold hover:bg-stone-100 cursor-pointer"
                      >
                        -$25
                      </button>
                      <span className="min-w-[78px] text-center text-sm font-bold text-[#0F2926]">
                        {formatCurrencyExact(rt.basePrice)}
                      </span>
                      <button
                        onClick={() => handleBumpRate(rt, 25)}
                        className="rounded-full border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold hover:bg-stone-100 cursor-pointer"
                      >
                        +$25
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(rt)}
                        className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F2926] hover:bg-stone-100 cursor-pointer"
                        title="Edit room category"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={async (e) => {
                e.preventDefault();
                setRoomError('');
                setRoomSuccess('');
                const targetResort = selectedResortId || data?.resorts[0]?._id;
                if (!targetResort) {
                  setRoomError('Please select a resort first.');
                  return;
                }
                const trimmedNum = newRoomNum.trim();
                const parsedFloor = Number(newRoomFloor);
                if (!trimmedNum) {
                  setRoomError('Room number is required.');
                  return;
                }
                if (!newRoomTypeId) {
                  setRoomError('Please select a room category.');
                  return;
                }
                if (!Number.isInteger(parsedFloor) || parsedFloor < 1 || parsedFloor > 50) {
                  setRoomError('Floor must be a whole number between 1 and 50.');
                  return;
                }
                setRoomSubmitting(true);
                try {
                  await apiRequest('/manager/rooms', {
                    method: 'POST',
                    body: JSON.stringify({
                      resortId: targetResort,
                      roomTypeId: newRoomTypeId,
                      roomNumber: trimmedNum,
                      floor: parsedFloor,
                      housekeepingStatus: newRoomStatus,
                      isActive: newRoomActive,
                      notes: newRoomNotes.trim() || undefined,
                    }),
                  });
                  setNewRoomNum('');
                  setNewRoomFloor('2');
                  setNewRoomStatus('available');
                  setNewRoomActive(true);
                  setNewRoomNotes('');
                  setRoomSuccess(`Room "${trimmedNum}" added to inventory.`);
                  await loadAnalytics(selectedResortId);
                } catch (err) {
                  setRoomError(err instanceof Error ? err.message : 'Failed to add room.');
                } finally {
                  setRoomSubmitting(false);
                }
              }} className="mt-6 border-t border-stone-200 pt-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Add Physical Room Unit
                  </p>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRoomActive}
                      onChange={(e) => setNewRoomActive(e.target.checked)}
                      className="rounded border-stone-300 text-[#0F2926] focus:ring-[#0F2926]"
                    />
                    Active
                  </label>
                </div>
                {roomError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {roomError}
                  </div>
                )}
                {roomSuccess && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                    {roomSuccess}
                  </div>
                )}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    value={newRoomTypeId}
                    onChange={(e) => setNewRoomTypeId(e.target.value)}
                    className="rounded-xl border border-stone-300 px-2.5 py-2 text-xs"
                  >
                    {data?.roomTypes.map((rt) => (
                      <option key={rt._id} value={rt._id}>
                        {rt.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={newRoomNum}
                    onChange={(e) => setNewRoomNum(e.target.value)}
                    placeholder="Unit # (e.g. 108)"
                    className="rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={newRoomFloor}
                    onChange={(e) => setNewRoomFloor(e.target.value)}
                    placeholder="Floor"
                    className="rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                  <select
                    value={newRoomStatus}
                    onChange={(e) =>
                      setNewRoomStatus(
                        e.target.value as 'available' | 'occupied' | 'dirty' | 'cleaning' | 'maintenance'
                      )
                    }
                    className="rounded-xl border border-stone-300 px-2.5 py-2 text-xs"
                  >
                    <option value="available">Available</option>
                    <option value="occupied">Occupied</option>
                    <option value="dirty">Dirty</option>
                    <option value="cleaning">Cleaning</option>
                    <option value="maintenance">Maintenance</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={newRoomNotes}
                  onChange={(e) => setNewRoomNotes(e.target.value)}
                  placeholder="Room notes / description (optional)"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNewRoomNum('');
                      setNewRoomFloor('2');
                      setNewRoomStatus('available');
                      setNewRoomActive(true);
                      setNewRoomNotes('');
                      setRoomError('');
                      setRoomSuccess('');
                    }}
                    className="rounded-full border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={roomSubmitting}
                    className="rounded-full bg-[#0F2926] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#173D38] disabled:opacity-50 cursor-pointer"
                  >
                    {roomSubmitting ? 'Saving...' : 'Save Room'}
                  </button>
                </div>
              </form>

              <form id="add-room-category" onSubmit={handleCreateRoomCategory} className="mt-6 border-t border-stone-200 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Create Room Category
                  </p>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={catActive}
                      onChange={(e) => setCatActive(e.target.checked)}
                      className="rounded border-stone-300 text-[#0F2926] focus:ring-[#0F2926]"
                    />
                    Active
                  </label>
                </div>

                {catError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {catError}
                  </div>
                )}
                {catSuccess && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                    {catSuccess}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Category name (e.g. Oceanfront Suite)"
                    className="rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                  <select
                    value={catType}
                    onChange={(e) =>
                      setCatType(e.target.value as 'suite' | 'villa' | 'cabana' | 'penthouse')
                    }
                    className="rounded-xl border border-stone-300 px-2.5 py-2 text-xs"
                  >
                    <option value="suite">Suite</option>
                    <option value="villa">Villa</option>
                    <option value="cabana">Cabana</option>
                    <option value="penthouse">Penthouse</option>
                  </select>
                </div>

                <textarea
                  required
                  rows={2}
                  value={catDescription}
                  onChange={(e) => setCatDescription(e.target.value)}
                  placeholder="Description (min 10 characters)"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-stone-500">
                      Max Guests (1-12)
                    </label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={12}
                      value={catMaxGuests}
                      onChange={(e) => setCatMaxGuests(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-stone-500">
                      Base Price / Night ($)
                    </label>
                    <input
                      type="number"
                      required
                      min={50}
                      step="1"
                      value={catBasePrice}
                      onChange={(e) => setCatBasePrice(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <AmenitiesSelector selected={catAmenities} onChange={setCatAmenities} />
                <AccessibilityFeaturesSelector
                  selected={catAccessibilityFeatures}
                  onChange={setCatAccessibilityFeatures}
                  helpText="Select only features confirmed for this room category. Guests will use these values to filter room options."
                />

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-[#FAF8F5] px-3 py-2 text-xs font-medium text-[#0F2926] hover:bg-stone-100 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      Upload Image
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleCreateImageSelect}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="url"
                      value={catImageUrl}
                      onChange={(e) => setCatImageUrl(e.target.value)}
                      placeholder="Or paste Image URL (optional)"
                      className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-xs"
                    />
                  </div>
                  {catImageFile && (
                    <div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-[#FAF8F5] p-2">
                      <img
                        src={catImageFile.preview}
                        alt="Preview"
                        className="h-12 w-16 rounded-lg object-cover"
                      />
                      <span className="flex-1 text-xs text-stone-600">Image ready to upload</span>
                      <button
                        type="button"
                        onClick={() => setCatImageFile(null)}
                        className="rounded-full p-1 text-stone-500 hover:bg-stone-200 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={catSubmitting}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0F2926] py-2 text-xs font-semibold text-white hover:bg-[#173D38] disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {catSubmitting ? 'Creating Category...' : 'Create Room Category'}
                </button>
              </form>
            </div>

            {/* Seasonal Pricing Rules */}
            <div id="pricing-rules" className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs lg:col-span-6">
              <div className="flex items-center justify-between">
                <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
                  Dynamic Seasonal Pricing Rules
                </h2>
                <Tag className="h-5 w-5 text-[#9E7840]" />
              </div>

              <form onSubmit={handleCreateRule} className="mt-4 grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={ruleTitle}
                  onChange={(e) => setRuleTitle(e.target.value)}
                  placeholder="Rule title (e.g., Summer Solstice)"
                  className="col-span-2 rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
                <input
                  type="date"
                  required
                  value={ruleStart}
                  onChange={(e) => setRuleStart(e.target.value)}
                  className="rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
                <input
                  type="date"
                  required
                  value={ruleEnd}
                  onChange={(e) => setRuleEnd(e.target.value)}
                  className="rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-stone-500">
                    Multiplier (e.g. 1.2)
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="0.5"
                    max="3"
                    value={multiplier}
                    onChange={(e) => setMultiplier(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-stone-500">
                    Fixed +/- ($)
                  </label>
                  <input
                    type="number"
                    value={fixedAdj}
                    onChange={(e) => setFixedAdj(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0F2926] py-2 text-xs font-semibold text-white hover:bg-[#173D38] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Activate Seasonal Pricing Rule
                </button>
              </form>

              <div className="mt-5 space-y-2.5">
                {data?.pricingRules.map((rule) => (
                  <div
                    key={rule._id}
                    className="flex items-center justify-between rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-3"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#0F2926]">{rule.title}</p>
                      <p className="text-[11px] text-stone-500">
                        {formatDateShort(rule.startDate)} → {formatDateShort(rule.endDate)} • ×
                        {rule.multiplier} {rule.fixedAdjustment ? `+$${rule.fixedAdjustment}` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => handleToggleRule(rule._id)}
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                        rule.active
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {rule.active ? 'Active' : 'Paused'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <AvailabilityHeatmap resortId={selectedResortId || data?.activeResortId || undefined} />

          <CancellationAnalytics resortId={selectedResortId || data?.activeResortId || undefined} />

          <RevenueTrends resortId={selectedResortId || data?.activeResortId || undefined} />

          {/* Category Inventory Summary */}
          <div id="room-inventory" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
                  Category Inventory Summary
                </h2>
                <p className="text-xs text-stone-500">
                  Real-time room counts, availability, maintenance, and occupancy by category.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={inventorySearch}
                  onChange={(e) => setInventorySearch(e.target.value)}
                  placeholder="Search category..."
                  className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
                />
                <select
                  value={inventoryFilterType}
                  onChange={(e) => setInventoryFilterType(e.target.value)}
                  className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="all">All Types</option>
                  <option value="suite">Suite</option>
                  <option value="villa">Villa</option>
                  <option value="cabana">Cabana</option>
                  <option value="penthouse">Penthouse</option>
                </select>
              </div>
            </div>

            {(() => {
              const items = (data?.categoryInventorySummary || []).filter((item) => {
                const matchesSearch = item.name
                  .toLowerCase()
                  .includes(inventorySearch.trim().toLowerCase());
                const matchesType =
                  inventoryFilterType === 'all' || item.category === inventoryFilterType;
                return matchesSearch && matchesType;
              });

              const totals = items.reduce(
                (acc, item) => ({
                  total: acc.total + item.totalRooms,
                  available: acc.available + item.availableRooms,
                  occupied: acc.occupied + item.occupiedRooms,
                  maintenance: acc.maintenance + item.maintenanceRooms,
                  inactive: acc.inactive + item.inactiveRooms,
                }),
                { total: 0, available: 0, occupied: 0, maintenance: 0, inactive: 0 }
              );

              return (
                <>
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
                    <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
                      <p className="text-[10px] font-semibold uppercase text-stone-500">Total Rooms</p>
                      <p className="mt-1 text-lg font-bold text-[#0F2926]">{totals.total}</p>
                    </div>
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3">
                      <p className="text-[10px] font-semibold uppercase text-emerald-700">Available</p>
                      <p className="mt-1 text-lg font-bold text-emerald-900">{totals.available}</p>
                    </div>
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
                      <p className="text-[10px] font-semibold uppercase text-amber-700">Occupied</p>
                      <p className="mt-1 text-lg font-bold text-amber-900">{totals.occupied}</p>
                    </div>
                    <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3">
                      <p className="text-[10px] font-semibold uppercase text-rose-700">Maintenance</p>
                      <p className="mt-1 text-lg font-bold text-rose-900">{totals.maintenance}</p>
                    </div>
                    <div className="rounded-2xl border border-stone-200 bg-stone-100/80 p-3">
                      <p className="text-[10px] font-semibold uppercase text-stone-500">Inactive</p>
                      <p className="mt-1 text-lg font-bold text-stone-700">{totals.inactive}</p>
                    </div>
                  </div>

                  {items.length === 0 ? (
                    <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
                      No room categories match your current search or filter.
                    </div>
                  ) : (
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase tracking-wider text-stone-500">
                            <th className="py-2.5 pr-3">Category</th>
                            <th className="py-2.5 px-2">Base Price</th>
                            <th className="py-2.5 px-2 text-center">Total</th>
                            <th className="py-2.5 px-2 text-center">Active</th>
                            <th className="py-2.5 px-2 text-center">Available</th>
                            <th className="py-2.5 px-2 text-center">Occupied</th>
                            <th className="py-2.5 px-2 text-center">Maint.</th>
                            <th className="py-2.5 px-2 text-center">Inactive</th>
                            <th className="py-2.5 px-2 text-center">Occupancy</th>
                            <th className="py-2.5 pl-2 text-right">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {items.map((item) => {
                            const matchedRt = data?.roomTypes.find((rt) => rt._id === item.roomTypeId);
                            return (
                              <tr key={item.roomTypeId} className="hover:bg-[#FAF8F5]">
                                <td className="py-2.5 pr-3">
                                  <p className="font-semibold text-[#0F2926]">{item.name}</p>
                                  <p className="text-[11px] capitalize text-stone-500">{item.category}</p>
                                </td>
                                <td className="py-2.5 px-2 font-semibold text-[#0F2926]">
                                  {formatCurrencyExact(item.basePrice)}
                                </td>
                                <td className="py-2.5 px-2 text-center font-medium">{item.totalRooms}</td>
                                <td className="py-2.5 px-2 text-center">{item.activeRooms}</td>
                                <td className="py-2.5 px-2 text-center text-emerald-700 font-semibold">
                                  {item.availableRooms}
                                </td>
                                <td className="py-2.5 px-2 text-center text-amber-700 font-semibold">
                                  {item.occupiedRooms}
                                </td>
                                <td className="py-2.5 px-2 text-center text-rose-700">
                                  {item.maintenanceRooms}
                                </td>
                                <td className="py-2.5 px-2 text-center text-stone-500">
                                  {item.inactiveRooms}
                                </td>
                                <td className="py-2.5 px-2 text-center font-semibold text-[#0F2926]">
                                  {item.occupancyPercentage}%
                                </td>
                                <td className="py-2.5 pl-2 text-right">
                                  {matchedRt && (
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(matchedRt)}
                                      className="rounded-full border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F2926] hover:bg-stone-100 cursor-pointer"
                                    >
                                      Details
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        </>
      )}
        </div>
      </div>

      {editingRoomType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-3xl border border-stone-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="font-serif-display text-xl font-bold text-[#0F2926]">
                Edit Room Category
              </h3>
              <button
                type="button"
                onClick={closeEditModal}
                className="rounded-full p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateRoomCategory} className="mt-4 space-y-3">
              {editError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {editError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-stone-500">
                    Category Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-stone-500">
                    Category Type
                  </label>
                  <select
                    value={editType}
                    onChange={(e) =>
                      setEditType(e.target.value as 'suite' | 'villa' | 'cabana' | 'penthouse')
                    }
                    className="mt-1 w-full rounded-xl border border-stone-300 px-2.5 py-2 text-xs"
                  >
                    <option value="suite">Suite</option>
                    <option value="villa">Villa</option>
                    <option value="cabana">Cabana</option>
                    <option value="penthouse">Penthouse</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase text-stone-500">
                  Description
                </label>
                <textarea
                  required
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-stone-500">
                    Max Guests (1-12)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={12}
                    value={editMaxGuests}
                    onChange={(e) => setEditMaxGuests(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-stone-500">
                    Base Price / Night ($)
                  </label>
                  <input
                    type="number"
                    required
                    min={50}
                    step="1"
                    value={editBasePrice}
                    onChange={(e) => setEditBasePrice(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <AmenitiesSelector selected={editAmenities} onChange={setEditAmenities} />
              <AccessibilityFeaturesSelector
                selected={editAccessibilityFeatures}
                onChange={setEditAccessibilityFeatures}
                helpText="Select only features confirmed for this room category. Guests will use these values to filter room options."
              />

              <div>
                <label className="block text-[10px] font-semibold uppercase text-stone-500">
                  Category Image
                </label>
                <div className="mt-1 flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
                  {editImageUrl ? (
                    <img
                      src={editImageUrl}
                      alt={editName}
                      className="h-16 w-24 rounded-xl object-cover border border-stone-200"
                    />
                  ) : (
                    <div className="flex h-16 w-24 items-center justify-center rounded-xl border border-stone-200 bg-stone-100 text-stone-400">
                      <ImageIcon className="h-6 w-6" />
                    </div>
                  )}
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#0F2926] hover:bg-stone-100 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      {editImageLoading ? 'Uploading...' : editImageUrl ? 'Replace Image' : 'Upload Image'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={editImageLoading}
                        onChange={handleEditImageUpload}
                        className="hidden"
                      />
                    </label>
                    {editImageUrl && (
                      <button
                        type="button"
                        disabled={editImageLoading}
                        onClick={handleRemoveEditImage}
                        className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="rounded border-stone-300 text-[#0F2926] focus:ring-[#0F2926]"
                />
                Active (available for new bookings)
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-stone-200 pt-4">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="rounded-full border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="rounded-full bg-[#0F2926] px-5 py-2 text-xs font-semibold text-white hover:bg-[#173D38] disabled:opacity-50 cursor-pointer"
                >
                  {editSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="font-serif-display text-xl font-bold text-[#0F2926]">
                Edit Room {editingRoom.roomNumber}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingRoom(null);
                  setEditRoomError('');
                }}
                className="rounded-full p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setEditRoomError('');
                const trimmedNum = editRoomNumber.trim();
                const parsedFloor = Number(editRoomFloor);
                if (!trimmedNum) {
                  setEditRoomError('Room number is required.');
                  return;
                }
                if (!editRoomTypeId) {
                  setEditRoomError('Room category is required.');
                  return;
                }
                if (!Number.isInteger(parsedFloor) || parsedFloor < 1 || parsedFloor > 50) {
                  setEditRoomError('Floor must be a whole number between 1 and 50.');
                  return;
                }

                const origTypeId =
                  typeof editingRoom.roomTypeId === 'object' && editingRoom.roomTypeId !== null
                    ? editingRoom.roomTypeId._id
                    : editingRoom.roomTypeId;
                const importantChange =
                  editRoomTypeId !== origTypeId ||
                  (editingRoom.isActive !== false && !editRoomActive);
                if (
                  importantChange &&
                  !window.confirm(
                    'Changing room category or deactivating this room may affect availability. Continue?'
                  )
                ) {
                  return;
                }

                setEditRoomSubmitting(true);
                try {
                  await apiRequest(`/manager/rooms/${editingRoom._id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({
                      roomNumber: trimmedNum,
                      floor: parsedFloor,
                      roomTypeId: editRoomTypeId,
                      housekeepingStatus: editRoomStatus,
                      isActive: editRoomActive,
                      notes: editRoomNotes.trim(),
                    }),
                  });
                  setRoomSuccess(`Room "${trimmedNum}" updated.`);
                  setEditingRoom(null);
                  await loadAnalytics(selectedResortId);
                } catch (err) {
                  setEditRoomError(err instanceof Error ? err.message : 'Failed to update room.');
                } finally {
                  setEditRoomSubmitting(false);
                }
              }}
              className="mt-4 space-y-3"
            >
              {editRoomError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {editRoomError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-stone-500">
                    Room Number
                  </label>
                  <input
                    type="text"
                    required
                    value={editRoomNumber}
                    onChange={(e) => setEditRoomNumber(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-stone-500">
                    Floor (1-50)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={50}
                    value={editRoomFloor}
                    onChange={(e) => setEditRoomFloor(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase text-stone-500">
                  Room Category
                </label>
                <select
                  value={editRoomTypeId}
                  onChange={(e) => setEditRoomTypeId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-2.5 py-2 text-xs"
                >
                  {data?.roomTypes.map((rt) => (
                    <option key={rt._id} value={rt._id}>
                      {rt.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase text-stone-500">
                  Room Status
                </label>
                <select
                  value={editRoomStatus}
                  onChange={(e) =>
                    setEditRoomStatus(
                      e.target.value as 'available' | 'occupied' | 'dirty' | 'cleaning' | 'maintenance'
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-stone-300 px-2.5 py-2 text-xs"
                >
                  <option value="available">Available</option>
                  <option value="occupied">Occupied</option>
                  <option value="dirty">Dirty</option>
                  <option value="cleaning">Cleaning</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-semibold uppercase text-stone-500">
                  Notes / Description
                </label>
                <input
                  type="text"
                  value={editRoomNotes}
                  onChange={(e) => setEditRoomNotes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editRoomActive}
                  onChange={(e) => setEditRoomActive(e.target.checked)}
                  className="rounded border-stone-300 text-[#0F2926] focus:ring-[#0F2926]"
                />
                Active (available for guest bookings)
              </label>

              <div className="flex items-center justify-end gap-2 border-t border-stone-200 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setEditingRoom(null);
                    setEditRoomError('');
                  }}
                  className="rounded-full border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editRoomSubmitting}
                  className="rounded-full bg-[#0F2926] px-5 py-2 text-xs font-semibold text-white hover:bg-[#173D38] disabled:opacity-50 cursor-pointer"
                >
                  {editRoomSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
