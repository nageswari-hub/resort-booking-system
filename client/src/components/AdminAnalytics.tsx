import { useEffect, useState } from 'react';
import { Activity, CalendarDays, RefreshCw, UserRoundPlus } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { adminAnalyticsRanges, getAdminAnalyticsPath, hasAnalyticsActivity } from '../lib/adminAnalytics.js';

type RangeDays = 7 | 30 | 90;
type TrendKey = 'bookings' | 'userRegistrations' | 'resortCreations';

interface TrendPoint {
  date: string;
  bookings: number;
  userRegistrations: number;
  resortCreations: number;
}

interface AnalyticsResponse {
  days: RangeDays;
  startDate: string;
  endDate: string;
  trends: TrendPoint[];
}

function TrendChart({
  title,
  description,
  metric,
  color,
  emptyMessage,
  points,
}: {
  title: string;
  description: string;
  metric: TrendKey;
  color: string;
  emptyMessage: string;
  points: TrendPoint[];
}) {
  const values = points.map((point) => point[metric]);
  const maximum = Math.max(1, ...values);
  const width = 800;
  const height = 250;
  const left = 48;
  const right = 18;
  const top = 16;
  const bottom = 38;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const xFor = (index: number) => left + (index * plotWidth) / Math.max(1, points.length - 1);
  const yFor = (value: number) => top + plotHeight - (value / maximum) * plotHeight;
  const line = values.map((value, index) => `${xFor(index)},${yFor(value)}`).join(' ');
  const labelIndexes = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="mb-4">
        <h2 className="font-serif-display text-lg font-bold text-[#0F2926]">{title}</h2>
        <p className="mt-1 text-xs text-stone-500">{description}</p>
      </div>
      {values.length === 0 || values.every((value) => value === 0) ? (
        <div role="status" className="flex h-56 items-center justify-center rounded-xl bg-[#FAF8F5] px-4 text-center text-sm text-stone-500">
          {emptyMessage}
        </div>
      ) : (
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title} className="h-56 w-full overflow-visible">
          {[0, 0.5, 1].map((fraction) => {
            const y = top + plotHeight * fraction;
            const label = Math.round(maximum * (1 - fraction));
            return (
              <g key={fraction}>
                <line x1={left} x2={width - right} y1={y} y2={y} stroke="#E7E5E4" strokeDasharray="4 5" />
                <text x={left - 10} y={y + 4} textAnchor="end" fill="#78716C" fontSize="11">{label}</text>
              </g>
            );
          })}
          <polyline points={line} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
          {values.map((value, index) => (
            <circle key={points[index].date} cx={xFor(index)} cy={yFor(value)} r={points.length <= 30 ? 3.5 : 2.5} fill={color} />
          ))}
          {labelIndexes.map((index) => (
            <text key={points[index].date} x={xFor(index)} y={height - 9} textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'} fill="#78716C" fontSize="11">
              {new Date(`${points[index].date}T00:00:00.000Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })}
            </text>
          ))}
        </svg>
      )}
    </section>
  );
}

export function AdminAnalytics() {
  const [days, setDays] = useState<RangeDays>(30);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    apiRequest<AnalyticsResponse>(getAdminAnalyticsPath(days))
      .then((response) => {
        if (!cancelled) setData(response);
      })
      .catch((requestError) => {
        if (!cancelled) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load analytics.');
          setData(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [days, retry]);

  const descriptions = data
    ? `${new Date(`${data.startDate}T00:00:00.000Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} – ${new Date(`${data.endDate}T00:00:00.000Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}`
    : `Last ${days} days`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-emerald-50 p-2.5 text-emerald-800"><CalendarDays className="h-5 w-5" /></span>
          <div>
            <p className="text-sm font-semibold text-[#0F2926]">Date range</p>
            <p className="mt-1 text-xs text-stone-500">{descriptions} · grouped by UTC creation date</p>
          </div>
        </div>
        <div role="group" aria-label="Analytics date range" className="inline-flex rounded-xl border border-stone-200 bg-[#FAF8F5] p-1">
          {adminAnalyticsRanges.map((range) => (
            <button
              key={range}
              type="button"
              aria-pressed={days === range}
              onClick={() => setDays(range)}
              className={`min-w-16 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${days === range ? 'bg-[#0F2926] text-white shadow-sm' : 'text-stone-600 hover:bg-white'}`}
            >
              {range} days
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div aria-label="Loading analytics" className="grid gap-4 xl:grid-cols-3">
          {[0, 1, 2].map((item) => <div key={item} className="h-80 animate-pulse rounded-2xl bg-stone-200/70" />)}
        </div>
      ) : error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-white p-8 text-center">
          <p className="font-semibold text-red-800">Unable to load analytics.</p>
          <p className="mt-1 text-sm text-stone-600">{error}</p>
          <button type="button" onClick={() => setRetry((value) => value + 1)} className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#0F2926] px-4 py-2 text-sm font-semibold text-white">
            <RefreshCw className="h-4 w-4" /> Retry
          </button>
        </div>
      ) : data ? (
        <>
          {!hasAnalyticsActivity(data.trends) && (
            <div role="status" className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm text-stone-600">
              <Activity className="h-4 w-4 text-stone-400" /> No bookings, registrations, or resorts were recorded during this range.
            </div>
          )}
          <div className="grid gap-4 xl:grid-cols-3">
            <TrendChart title="Booking trends" description="Bookings created per day" metric="bookings" color="#0F766E" emptyMessage="No bookings were created during this range." points={data.trends} />
            <TrendChart title="User registrations" description="New platform accounts per day" metric="userRegistrations" color="#9E7840" emptyMessage="No users registered during this range." points={data.trends} />
            <TrendChart title="Resort growth" description="Resorts added per day" metric="resortCreations" color="#7C3AED" emptyMessage="No resorts were added during this range." points={data.trends} />
          </div>
        </>
      ) : null}
      <p className="flex items-center gap-2 text-[11px] text-stone-400">
        <UserRoundPlus className="h-3.5 w-3.5" /> Trends reflect record creation timestamps; no revenue estimates are included.
      </p>
    </div>
  );
}
