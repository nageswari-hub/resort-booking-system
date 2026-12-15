Here is the full resolved `HomePage.tsx` combining **accessibility filtering** (`feat/guest-accessibility-filters`) and **resort comparison** (`main`). Replace the entire file (`Ctrl+A` then `Ctrl+V`):

```tsx
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { AccessibilityFeaturesSelector } from '../components/AccessibilityFeaturesSelector';
import { ComparisonDialog } from '../components/ComparisonDialog';
import { apiRequest } from '../lib/api';
import { formatCurrency, toDateInputValue } from '../lib/format';
import {
  formatComparisonValue,
  MAX_COMPARISON_ITEMS,
  toggleComparisonSelection,
} from '../lib/resortComparison.js';
import { Resort } from '../types';
import type { ComparisonOption } from '../components/ComparisonDialog';

export function HomePage() {
  const [resorts, setResorts] = useState<Resort[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [checkIn, setCheckIn] = useState(toDateInputValue(3));
  const [checkOut, setCheckOut] = useState(toDateInputValue(7));
  const [guests, setGuests] = useState(2);
  const [accessibilityFeatures, setAccessibilityFeatures] = useState<string[]>([]);
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [compareError, setCompareError] = useState('');

  const loadResorts = async (query = '', features = accessibilityFeatures) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('search', query.trim());
      features.forEach((feature) => params.append('accessibility', feature));
      const qs = params.toString();
      const res = await apiRequest<{ resorts: Resort[] }>(`/resorts${qs ? `?${qs}` : ''}`);
      setResorts(res.resorts);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResorts();
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedCompareIds([]);
    setCompareError('');
    loadResorts(search, accessibilityFeatures);
  };

  const getResortUrl = (resort: Resort) => {
    const params = new URLSearchParams({ checkIn, checkOut, guests: String(guests) });
    accessibilityFeatures.forEach((feature) => params.append('accessibility', feature));
    return `/resorts/${resort.slug}?${params.toString()}`;
  };

  const handleToggleResortComparison = (resortId: string) => {
    const alreadySelected = selectedCompareIds.includes(resortId);
    if (!alreadySelected && selectedCompareIds.length >= MAX_COMPARISON_ITEMS) {
      setCompareError(`Compare up to ${MAX_COMPARISON_ITEMS} resorts at a time.`);
      return;
    }

    setCompareError('');
    setSelectedCompareIds((current) => toggleComparisonSelection(current, resortId));
  };

  const selectedResorts = selectedCompareIds
    .map((id) => resorts.find((resort) => resort._id === id))
    .filter((resort): resort is Resort => Boolean(resort));
  const resortComparisonOptions: ComparisonOption[] = selectedResorts.map((resort) => ({
    id: resort._id,
    name: resort.name,
    rows: [
      {
        label: 'Location',
        value: formatComparisonValue([resort.location, resort.country].filter(Boolean).join(', ')),
      },
      {
        label: 'Guest rating',
        value: formatComparisonValue(resort.rating > 0 ? resort.rating.toFixed(1) : null),
      },
      {
        label: 'Starting price / night',
        value:
          resort.startingPrice && resort.startingPrice > 0
            ? formatCurrency(resort.startingPrice)
            : formatComparisonValue(null),
      },
      {
        label: 'Maximum guests',
        value: resort.roomTypesCount ? formatComparisonValue(resort.maxGuests) : 'Not available',
      },
      {
        label: 'Room types',
        value: resort.roomTypesCount
          ? formatComparisonValue(resort.roomTypesCount)
          : formatComparisonValue(null),
      },
      {
        label: 'Amenities',
        value: resort.amenities?.length
          ? formatComparisonValue(resort.amenities.join(', '))
          : formatComparisonValue(null),
      },
    ],
  }));

  return (
    <div>
      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-[#0F2926] text-white">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-35"
          style={{
            backgroundImage:
              'url(https://images.unsplash.com/photo-1573843981267-be1999ff37cd?auto=format&fit=crop&w=1800&q=80)',
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-24">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C59B5F]/40 bg-[#C59B5F]/15 px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-[#E5C697]">
              <Sparkles className="h-3.5 w-3.5" />
              Curated Sanctuary Collection
            </span>
            <h1 className="mt-4 font-serif-display text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">
              Private resorts, unified with real-time hospitality intelligence.
            </h1>
            <p className="mt-4 max-w-2xl text-base text-stone-200 sm:text-lg">
              Reserve overwater villas, alpine chalets, and coastal suites with live MongoDB Atlas
              availability—powered by dedicated Guest, Front-Desk, Manager, and Super-Admin
              dashboards.
            </p>
          </div>

          {/* Search Bar */}
          <form
            onSubmit={handleSearch}
            className="mt-10 grid grid-cols-1 gap-3 rounded-2xl bg-white p-3 text-stone-900 shadow-2xl sm:grid-cols-2 lg:grid-cols-12"
          >
            <div className="flex items-center gap-2.5 rounded-xl bg-[#FAF8F5] px-3.5 py-2.5 lg:col-span-4">
              <Search className="h-4 w-4 text-[#9E7840]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Destination, resort, or country..."
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-[#FAF8F5] px-3.5 py-2.5 lg:col-span-3">
              <CalendarDays className="h-4 w-4 text-[#9E7840]" />
              <input
                type="date"
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-[#FAF8F5] px-3.5 py-2.5 lg:col-span-3">
              <CalendarDays className="h-4 w-4 text-[#9E7840]" />
              <input
                type="date"
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2 lg:col-span-2">
              <div className="flex flex-1 items-center gap-1.5 rounded-xl bg-[#FAF8F5] px-3 py-2.5">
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
              <button
                type="submit"
                className="rounded-xl bg-[#0F2926] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173D38] cursor-pointer"
              >
                Search
              </button>
            </div>
            <div className="sm:col-span-2 lg:col-span-12">
              <AccessibilityFeaturesSelector
                selected={accessibilityFeatures}
                onChange={setAccessibilityFeatures}
                helpText="Room types must include every selected feature. Results use only manager-entered accessibility details."
              />
            </div>
          </form>
        </div>
      </section>

      {/* Resorts Grid */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#9E7840]">
              Featured Destinations
            </p>
            <h2 className="mt-1 font-serif-display text-3xl font-bold text-[#0F2926]">
              Explore Our Resort Portfolio
            </h2>
          </div>
          <p className="text-sm text-stone-600">
            Showing {resorts.length} {resorts.length === 1 ? 'property' : 'properties'} with live
            inventory
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4">
          <div>
            <p className="text-sm font-semibold text-[#0F2926]">Compare resorts</p>
            <p className="text-xs text-stone-600">
              Select 2-{MAX_COMPARISON_ITEMS} resorts to compare their details.
              {selectedCompareIds.length > 0 && ` ${selectedCompareIds.length} selected.`}
            </p>
            {compareError && (
              <p role="alert" className="mt-1 text-xs text-rose-700">
                {compareError}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {selectedCompareIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCompareIds([]);
                  setCompareError('');
                }}
                className="rounded-full border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsCompareOpen(true)}
              disabled={selectedResorts.length < 2}
              className="rounded-full bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173D38] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Compare selected
            </button>
          </div>
        </div>

        {loading ? (
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-96 animate-pulse rounded-3xl bg-stone-200/70" />
            ))}
          </div>
        ) : resorts.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-stone-200 bg-white p-10 text-center">
            <p className="text-stone-600">No resorts matched your filter.</p>
            <button
              onClick={() => {
                setSearch('');
                setAccessibilityFeatures([]);
                loadResorts('', []);
              }}
              className="mt-3 text-sm font-semibold text-[#0F2926] underline cursor-pointer"
            >
              Reset search
            </button>
          </div>
        ) : (
          <div className="mt-8 grid gap-7 md:grid-cols-2 lg:grid-cols-3">
            {resorts.map((resort) => {
              const isSelected = selectedCompareIds.includes(resort._id);
              const resortUrl = getResortUrl(resort);
              return (
                <article
                  key={resort._id}
                  className="overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-xs transition-all hover:-translate-y-1 hover:shadow-xl"
                >
                  <Link to={resortUrl} className="group block">
                    <div className="relative h-56 overflow-hidden">
                      <img
                        src={resort.heroImage}
                        alt={resort.name}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-[#0F2926] shadow-sm">
                        <Star className="h-3.5 w-3.5 fill-[#C59B5F] text-[#C59B5F]" />
                        {resort.rating.toFixed(1)}
                      </div>
                    </div>
                    <div className="p-6 pb-0">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[#9E7840]">
                        <MapPin className="h-3.5 w-3.5" />
                        {resort.location}, {resort.country}
                      </div>
                      <h3 className="mt-1.5 font-serif-display text-xl font-bold text-[#0F2926]">
                        {resort.name}
                      </h3>
                      <p className="mt-2 line-clamp-2 text-sm text-stone-600">{resort.tagline}</p>
                      <div className="mt-4 flex flex-wrap gap-1.5">
                        {resort.amenities.slice(0, 3).map((amenity) => (
                          <span
                            key={amenity}
                            className="rounded-full bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-medium text-stone-700"
                          >
                            {amenity}
                          </span>
                        ))}
                      </div>
                    </div>
                  </Link>
                  <div className="px-6 pb-6">
                    <div className="mt-5 flex items-center justify-between border-t border-stone-100 pt-4">
                      <div>
                        <span className="text-xs text-stone-500">From</span>
                        <p className="text-lg font-bold text-[#0F2926]">
                          {formatCurrency(resort.startingPrice || 0)}
                          <span className="text-xs font-normal text-stone-500"> / night</span>
                        </p>
                      </div>
                      <Link
                        to={resortUrl}
                        className="inline-flex items-center gap-1 rounded-full bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173D38]"
                      >
                        Check Availability
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleResortComparison(resort._id)}
                      disabled={!isSelected && selectedCompareIds.length >= MAX_COMPARISON_ITEMS}
                      aria-pressed={isSelected}
                      className="mt-4 w-full rounded-full border border-[#0F2926] px-4 py-2 text-xs font-semibold text-[#0F2926] hover:bg-[#FAF8F5] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isSelected ? 'Remove from comparison' : 'Add to comparison'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Multi-Dashboard Architecture Highlights */}
      <section className="border-t border-stone-200/80 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#9E7840]">
                4 Role-Based Workspaces
              </p>
              <h2 className="mt-1 font-serif-display text-3xl font-bold text-[#0F2926]">
                One Platform, Four Dedicated Dashboards
              </h2>
            </div>
            <Link
              to="/auth"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F2926] hover:underline"
            >
              Try 1-Click Demo Personas
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-5">
              <Sparkles className="h-6 w-6 text-[#9E7840]" />
              <h3 className="mt-3 font-semibold text-[#0F2926]">1. Guest Portal</h3>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                Live suite discovery, add-on checkout, itinerary tracking, cancellations, and
                concierge requests.
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-5">
              <UserCheck className="h-6 w-6 text-[#9E7840]" />
              <h3 className="mt-3 font-semibold text-[#0F2926]">2. Staff Front Desk</h3>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                Arrivals/departures queue, 1-click check-in/out, housekeeping room matrix, and
                service tickets.
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-5">
              <TrendingUp className="h-6 w-6 text-[#9E7840]" />
              <h3 className="mt-3 font-semibold text-[#0F2926]">3. Manager Analytics</h3>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                MongoDB aggregation KPIs (Occupancy, ADR, RevPAR), inventory CRUD, and seasonal rate
                rules.
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-5">
              <ShieldCheck className="h-6 w-6 text-[#9E7840]" />
              <h3 className="mt-3 font-semibold text-[#0F2926]">4. Super-Admin</h3>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                Multi-resort onboarding, RBAC user governance, global booking ledger, and audit
                logs.
              </p>
            </div>
          </div>
        </div>
      </section>
      {isCompareOpen && selectedResorts.length >= 2 && (
        <ComparisonDialog
          title="Compare resorts"
          options={resortComparisonOptions}
          onClose={() => setIsCompareOpen(false)}
        />
      )}
    </div>
  );
}
```