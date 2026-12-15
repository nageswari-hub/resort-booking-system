import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  BedDouble,
  CalendarDays,
  CheckCircle2,
  Heart,
  MapPin,
  Maximize2,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { ComparisonDialog } from '../components/ComparisonDialog';
import { apiRequest } from '../lib/api';
import { formatCurrencyExact, toDateInputValue } from '../lib/format';
import {
  formatComparisonValue,
  MAX_COMPARISON_ITEMS,
  toggleComparisonSelection,
} from '../lib/resortComparison.js';
import { Resort, RoomType } from '../types';
import type { ComparisonOption } from '../components/ComparisonDialog';
import { BookingModal } from '../components/BookingModal';
import {
  ACCESSIBILITY_FEATURE_OPTIONS,
  AccessibilityFeaturesSelector,
} from '../components/AccessibilityFeaturesSelector';
import { useAuth } from '../context/AuthContext';

export function ResortDetailPage() {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();

  const [checkIn, setCheckIn] = useState(searchParams.get('checkIn') || toDateInputValue(3));
  const [checkOut, setCheckOut] = useState(searchParams.get('checkOut') || toDateInputValue(7));
  const [guests, setGuests] = useState(Number(searchParams.get('guests') || 2));
  const [accessibilityFeatures, setAccessibilityFeatures] = useState(
    searchParams.getAll('accessibility')
  );

  const [resort, setResort] = useState<Resort | null>(null);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedRoomType, setSelectedRoomType] = useState<RoomType | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);
  const [favoriteLoading, setFavoriteLoading] = useState(false);
  const [favoriteError, setFavoriteError] = useState('');
  const [selectedRoomTypeIds, setSelectedRoomTypeIds] = useState<string[]>([]);
  const [isRoomComparisonOpen, setIsRoomComparisonOpen] = useState(false);
  const [roomComparisonError, setRoomComparisonError] = useState('');

  const fetchDetail = async (
    ci: string,
    co: string,
    g: number,
    features = accessibilityFeatures
  ) => {
    if (!slug) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ checkIn: ci, checkOut: co, guests: String(g) });
      features.forEach((feature) => params.append('accessibility', feature));
      const res = await apiRequest<{ resort: Resort; roomTypes: RoomType[] }>(
        `/resorts/${slug}?${params.toString()}`
      );
      setResort(res.resort);
      setRoomTypes(res.roomTypes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load resort details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSelectedRoomTypeIds([]);
    setIsRoomComparisonOpen(false);
    setRoomComparisonError('');
    fetchDetail(checkIn, checkOut, guests);
  }, [slug]);

  useEffect(() => {
    let cancelled = false;
    if (!resort || user?.role !== 'guest') {
      setIsFavorite(false);
      setFavoriteError('');
      setFavoriteLoading(false);
      return;
    }

    setFavoriteLoading(true);
    apiRequest<{ favorites: Resort[] }>('/guest/favorites')
      .then(({ favorites }) => {
        if (!cancelled) setIsFavorite(favorites.some((favorite) => favorite._id === resort._id));
      })
      .catch((err) => {
        if (!cancelled) {
          setFavoriteError(err instanceof Error ? err.message : 'Could not load favorite status.');
        }
      })
      .finally(() => {
        if (!cancelled) setFavoriteLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [resort?._id, user?.id, user?.role]);

  const handleToggleFavorite = async () => {
    if (!resort || user?.role !== 'guest') return;

    setFavoriteLoading(true);
    setFavoriteError('');
    try {
      const { favorites } = await apiRequest<{ favorites: Resort[] }>(
        `/guest/favorites/${resort._id}`,
        { method: isFavorite ? 'DELETE' : 'PUT' }
      );
      setIsFavorite(favorites.some((favorite) => favorite._id === resort._id));
    } catch (err) {
      setFavoriteError(err instanceof Error ? err.message : 'Could not update favorite resort.');
    } finally {
      setFavoriteLoading(false);
    }
  };

  const handleToggleRoomComparison = (roomTypeId: string) => {
    const alreadySelected = selectedRoomTypeIds.includes(roomTypeId);
    if (!alreadySelected && selectedRoomTypeIds.length >= MAX_COMPARISON_ITEMS) {
      setRoomComparisonError(`Compare up to ${MAX_COMPARISON_ITEMS} room types at a time.`);
      return;
    }

    setRoomComparisonError('');
    setSelectedRoomTypeIds((current) => toggleComparisonSelection(current, roomTypeId));
  };

  const selectedRoomTypes = selectedRoomTypeIds
    .map((id) => roomTypes.find((roomType) => roomType._id === id))
    .filter((roomType): roomType is RoomType => Boolean(roomType));
  const roomComparisonOptions: ComparisonOption[] = selectedRoomTypes.map((roomType) => ({
    id: roomType._id,
    name: roomType.name,
    rows: [
      { label: 'Category', value: formatComparisonValue(roomType.category) },
      { label: 'Description', value: formatComparisonValue(roomType.description) },
      {
        label: 'Base price / night',
        value:
          roomType.basePrice > 0
            ? formatCurrencyExact(roomType.basePrice)
            : formatComparisonValue(null),
      },
      { label: 'Maximum guests', value: formatComparisonValue(roomType.maxGuests) },
      {
        label: 'Room size',
        value:
          roomType.sizeSqFt > 0
            ? `${formatComparisonValue(roomType.sizeSqFt)} sq ft`
            : formatComparisonValue(null),
      },
      { label: 'Bed configuration', value: formatComparisonValue(roomType.bedConfig) },
      {
        label: 'Amenities',
        value: roomType.amenities?.length
          ? formatComparisonValue(roomType.amenities.join(', '))
          : formatComparisonValue(null),
      },
      {
        label: 'Available units for selected dates',
        value:
          roomType.availableCount === null || roomType.availableCount === undefined
            ? formatComparisonValue(null)
            : `${roomType.availableCount}`,
      },
    ],
  }));

  const handleCheckAvailability = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams({ checkIn, checkOut, guests: String(guests) });
    accessibilityFeatures.forEach((feature) => params.append('accessibility', feature));
    setSearchParams(params);
    fetchDetail(checkIn, checkOut, guests, accessibilityFeatures);
  };

  if (loading && !resort) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="h-72 animate-pulse rounded-3xl bg-stone-200/70" />
      </div>
    );
  }

  if (error || !resort) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-rose-700 font-medium">{error || 'Resort not found.'}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {/* Hero header */}
      <div className="overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
        <div className="relative h-72 sm:h-96">
          <img src={resort.heroImage} alt={resort.name} className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          {user?.role === 'guest' ? (
            <button
              type="button"
              onClick={handleToggleFavorite}
              disabled={favoriteLoading}
              aria-pressed={isFavorite}
              className="absolute right-5 top-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#0F2926] shadow-md disabled:opacity-60"
            >
              <Heart
                className={`h-4 w-4 ${isFavorite ? 'fill-rose-600 text-rose-600' : ''}`}
                aria-hidden="true"
              />
              {favoriteLoading ? 'Saving...' : isFavorite ? 'Saved' : 'Save resort'}
            </button>
          ) : !user ? (
            <Link
              to="/auth"
              className="absolute right-5 top-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#0F2926] shadow-md"
            >
              Sign in to save
            </Link>
          ) : null}
          <div className="absolute bottom-6 left-6 right-6 text-white">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#E5C697]">
              <MapPin className="h-3.5 w-3.5" />
              {resort.location}, {resort.country}
              <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-white backdrop-blur-xs">
                <Star className="h-3 w-3 fill-[#C59B5F] text-[#C59B5F]" />
                {resort.rating.toFixed(1)}
              </span>
            </div>
            <h1 className="mt-2 font-serif-display text-3xl font-bold sm:text-5xl">
              {resort.name}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-stone-200 sm:text-base">
              {resort.description}
            </p>
          </div>
        </div>
        {favoriteError && (
          <p
            role="alert"
            className="border-t border-rose-200 bg-rose-50 px-6 py-3 text-sm text-rose-700"
          >
            {favoriteError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-stone-200 bg-[#FAF8F5] px-6 py-4">
          {resort.amenities.map((a) => (
            <span
              key={a}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1 text-xs font-medium text-stone-700"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
              {a}
            </span>
          ))}
        </div>
      </div>

      {/* Live Availability Filter */}
      <form
        onSubmit={handleCheckAvailability}
        className="mt-8 grid grid-cols-1 gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:grid-cols-4"
      >
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
            Check-In
          </label>
          <div className="mt-1 flex items-center gap-2 rounded-xl border border-stone-300 px-3 py-2">
            <CalendarDays className="h-4 w-4 text-[#9E7840]" />
            <input
              type="date"
              value={checkIn}
              onChange={(e) => setCheckIn(e.target.value)}
              className="w-full text-sm focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
            Check-Out
          </label>
          <div className="mt-1 flex items-center gap-2 rounded-xl border border-stone-300 px-3 py-2">
            <CalendarDays className="h-4 w-4 text-[#9E7840]" />
            <input
              type="date"
              value={checkOut}
              onChange={(e) => setCheckOut(e.target.value)}
              className="w-full text-sm focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
            Guests
          </label>
          <div className="mt-1 flex items-center gap-2 rounded-xl border border-stone-300 px-3 py-2">
            <Users className="h-4 w-4 text-[#9E7840]" />
            <select
              value={guests}
              onChange={(e) => setGuests(Number(e.target.value))}
              className="w-full bg-transparent text-sm focus:outline-none"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? 'Guest' : 'Guests'}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex items-end">
          <button
            type="submit"
            className="w-full rounded-xl bg-[#0F2926] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173D38] cursor-pointer"
          >
            Update Live Availability
          </button>
        </div>
        <div className="sm:col-span-4">
          <AccessibilityFeaturesSelector
            selected={accessibilityFeatures}
            onChange={setAccessibilityFeatures}
            helpText="Room types must include every selected feature. Results use only manager-entered accessibility details."
          />
        </div>
      </form>

      {/* Suites & Villas List */}
      <div className="mt-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-serif-display text-2xl font-bold text-[#0F2926]">
              Available Suites, Villas & Residences
            </h2>
            <p className="mt-1 text-xs text-stone-600">
              Select up to {MAX_COMPARISON_ITEMS} room types to compare.
              {selectedRoomTypeIds.length > 0 && ` ${selectedRoomTypeIds.length} selected.`}
            </p>
            {roomComparisonError && (
              <p role="alert" className="mt-1 text-xs text-rose-700">
                {roomComparisonError}
              </p>
            )}
          </div>
          <div className="flex gap-2">
            {selectedRoomTypeIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedRoomTypeIds([]);
                  setRoomComparisonError('');
                }}
                className="rounded-full border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsRoomComparisonOpen(true)}
              disabled={selectedRoomTypes.length < 2}
              className="rounded-full bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173D38] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Compare rooms
            </button>
          </div>
        </div>

        {roomTypes.length === 0 && (
          <p className="rounded-xl border border-stone-200 bg-white p-4 text-sm text-stone-600">
            No room categories match the selected availability and accessibility filters.
          </p>
        )}

        {roomTypes.map((rt) => {
          const available = rt.availableCount ?? 0;
          const canBook = available > 0 && (rt.meetsGuestCount ?? true);
          const nightly = rt.pricingPreview ? rt.pricingPreview.adjustedNightlyRate : rt.basePrice;

          return (
            <div
              key={rt._id}
              className="grid overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-xs md:grid-cols-12"
            >
              <div className="md:col-span-4 h-64 md:h-auto">
                <img
                  src={rt.images[0] || resort.heroImage}
                  alt={rt.name}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-col justify-between p-6 md:col-span-8">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#FAF8F5] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#9E7840]">
                        {rt.category}
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          available > 0
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {available > 0 ? `${available} unit(s) available` : 'Sold out for dates'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleRoomComparison(rt._id)}
                      disabled={
                        !selectedRoomTypeIds.includes(rt._id) &&
                        selectedRoomTypeIds.length >= MAX_COMPARISON_ITEMS
                      }
                      aria-pressed={selectedRoomTypeIds.includes(rt._id)}
                      className="rounded-full border border-[#0F2926] px-3 py-1.5 text-xs font-semibold text-[#0F2926] hover:bg-[#FAF8F5] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {selectedRoomTypeIds.includes(rt._id) ? 'Remove from comparison' : 'Compare room'}
                    </button>
                  </div>

                  <h3 className="mt-2 font-serif-display text-2xl font-bold text-[#0F2926]">
                    {rt.name}
                  </h3>
                  <p className="mt-2 text-sm text-stone-600">{rt.description}</p>
                  {rt.accessibilityFeatures && rt.accessibilityFeatures.length > 0 && (
                    <div
                      className="mt-3 flex flex-wrap gap-1.5"
                      aria-label="Room accessibility features"
                    >
                      {rt.accessibilityFeatures.map((feature) => (
                        <span
                          key={feature}
                          className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800"
                        >
                          {ACCESSIBILITY_FEATURE_OPTIONS.find((option) => option.value === feature)
                            ?.label || feature}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-4 text-xs text-stone-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-4 w-4 text-[#9E7840]" />
                      Up to {rt.maxGuests} Guests
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Maximize2 className="h-4 w-4 text-[#9E7840]" />
                      {rt.sizeSqFt} sq ft
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <BedDouble className="h-4 w-4 text-[#9E7840]" />
                      {rt.bedConfig}
                    </span>
                  </div>

                  {rt.pricingPreview && rt.pricingPreview.appliedRuleTitles.length > 0 && (
                    <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                      <Sparkles className="h-3.5 w-3.5" />
                      Includes {rt.pricingPreview.appliedRuleTitles.join(', ')}
                    </div>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-stone-100 pt-4">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-bold text-[#0F2926]">
                        {formatCurrencyExact(nightly)}
                      </span>
                      <span className="text-xs text-stone-500">/ night</span>
                    </div>
                    {rt.pricingPreview && (
                      <p className="text-xs text-stone-500">
                        {rt.pricingPreview.nights}-night total (incl. tax):{' '}
                        <strong className="text-[#0F2926]">
                          {formatCurrencyExact(rt.pricingPreview.totalAmount)}
                        </strong>
                      </p>
                    )}
                  </div>

                  <button
                    disabled={!canBook}
                    onClick={() => setSelectedRoomType(rt)}
                    className="rounded-full bg-[#0F2926] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#173D38] disabled:cursor-not-allowed disabled:bg-stone-300 cursor-pointer"
                  >
                    {!rt.meetsGuestCount
                      ? `Max ${rt.maxGuests} Guests`
                      : available > 0
                        ? 'Reserve Now'
                        : 'Unavailable'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {selectedRoomType && (
        <BookingModal
          resort={resort}
          roomType={selectedRoomType}
          checkIn={checkIn}
          checkOut={checkOut}
          guestsCount={guests}
          onClose={() => setSelectedRoomType(null)}
        />
      )}
      {isRoomComparisonOpen && selectedRoomTypes.length >= 2 && (
        <ComparisonDialog
          title={`Compare room types at ${resort.name}`}
          options={roomComparisonOptions}
          onClose={() => setIsRoomComparisonOpen(false)}
        />
      )}
    </div>
  );
}
