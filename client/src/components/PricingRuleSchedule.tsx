import { useEffect, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { RoomType } from '../types';

interface ScheduleRule {
  id: string;
  title: string;
  roomTypeId: string | null;
  roomTypeName: string;
  startDate: string;
  endDate: string;
  multiplier: number;
  fixedAdjustment: number;
  active: boolean;
  scheduleStatus: 'active' | 'upcoming' | 'paused' | 'expired';
}

function getStatusBadge(status: ScheduleRule['scheduleStatus']): string {
  if (status === 'active') return 'bg-emerald-100 text-emerald-800';
  if (status === 'upcoming') return 'bg-sky-100 text-sky-800';
  if (status === 'paused') return 'bg-amber-100 text-amber-800';
  return 'bg-stone-200 text-stone-600';
}

export function PricingRuleSchedule({
  resortId,
  roomTypes,
}: {
  resortId?: string;
  roomTypes: RoomType[];
}) {
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [anchorDate, setAnchorDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [roomTypeId, setRoomTypeId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'upcoming' | 'paused' | 'expired'>('all');
  const [rules, setRules] = useState<ScheduleRule[]>([]);
  const [selectedRule, setSelectedRule] = useState<ScheduleRule | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const getWindow = () => {
    const base = new Date(`${anchorDate}T00:00:00.000Z`);
    if (viewMode === 'week') {
      const day = base.getUTCDay();
      const start = new Date(base);
      start.setUTCDate(start.getUTCDate() - day);
      const end = new Date(start);
      end.setUTCDate(end.getUTCDate() + 6);
      return { start, end };
    }
    const start = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), 1));
    const end = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0));
    return { start, end };
  };

  const { start: winStart, end: winEnd } = getWindow();
  const winStartStr = winStart.toISOString().slice(0, 10);
  const winEndStr = winEnd.toISOString().slice(0, 10);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({
          startDate: winStartStr,
          endDate: winEndStr,
          status: statusFilter,
        });
        if (resortId) params.set('resortId', resortId);
        if (roomTypeId) params.set('roomTypeId', roomTypeId);
        const res = await apiRequest<{ rules: ScheduleRule[] }>(
          `/manager/pricing-schedule?${params.toString()}`
        );
        if (active) setRules(res.rules);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load pricing schedule.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [resortId, winStartStr, winEndStr, roomTypeId, statusFilter]);

  const navigate = (dir: -1 | 1) => {
    const d = new Date(`${anchorDate}T00:00:00.000Z`);
    if (viewMode === 'week') d.setUTCDate(d.getUTCDate() + dir * 7);
    else d.setUTCMonth(d.getUTCMonth() + dir);
    setAnchorDate(d.toISOString().slice(0, 10));
  };

  const days: string[] = [];
  for (let cur = new Date(winStart); cur <= winEnd; cur.setUTCDate(cur.getUTCDate() + 1)) {
    days.push(cur.toISOString().slice(0, 10));
  }

  return (
    <div id="pricing-schedule" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Pricing Rule Schedule
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            {winStartStr} → {winEndStr}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={roomTypeId}
            onChange={(e) => setRoomTypeId(e.target.value)}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">All Categories</option>
            {roomTypes.map((rt) => (
              <option key={rt._id} value={rt._id}>
                {rt.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'all' | 'active' | 'upcoming' | 'paused' | 'expired')
            }
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="upcoming">Upcoming</option>
            <option value="paused">Paused</option>
            <option value="expired">Expired</option>
          </select>
          <div className="inline-flex rounded-full border border-stone-300 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`rounded-full px-2.5 py-1 font-semibold cursor-pointer ${
                viewMode === 'month' ? 'bg-[#0F2926] text-white' : 'text-stone-600'
              }`}
            >
              Month
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`rounded-full px-2.5 py-1 font-semibold cursor-pointer ${
                viewMode === 'week' ? 'bg-[#0F2926] text-white' : 'text-stone-600'
              }`}
            >
              Week
            </button>
          </div>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="rounded-full border border-stone-300 p-1.5 hover:bg-stone-100 cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(new Date().toISOString().slice(0, 10))}
            className="rounded-full border border-[#0F2926] bg-[#0F2926] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => navigate(1)}
            className="rounded-full border border-stone-300 p-1.5 hover:bg-stone-100 cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-44 animate-pulse rounded-2xl bg-stone-100" />
      ) : rules.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No pricing rules scheduled in this period.
        </div>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-7">
            {days.map((dayStr) => {
              const dayRules = rules.filter((r) => r.startDate <= dayStr && r.endDate >= dayStr);
              return (
                <div
                  key={dayStr}
                  className="min-h-[84px] rounded-2xl border border-stone-200 bg-[#FAF8F5] p-2"
                >
                  <p className="text-[10px] font-bold text-stone-500">{dayStr.slice(5)}</p>
                  <div className="mt-1 space-y-1">
                    {dayRules.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRule(r)}
                        className={`block w-full truncate rounded-lg px-1.5 py-0.5 text-left text-[10px] font-semibold cursor-pointer ${getStatusBadge(
                          r.scheduleStatus
                        )}`}
                      >
                        {r.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {selectedRule && (
            <div className="mt-4 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-[#0F2926]">{selectedRule.title}</p>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${getStatusBadge(
                    selectedRule.scheduleStatus
                  )}`}
                >
                  {selectedRule.scheduleStatus}
                </span>
              </div>
              <p className="mt-1 text-stone-600">
                Scope: <span className="font-semibold">{selectedRule.roomTypeName}</span> •{' '}
                {selectedRule.startDate} → {selectedRule.endDate} • ×{selectedRule.multiplier}{' '}
                {selectedRule.fixedAdjustment ? `+$${selectedRule.fixedAdjustment}` : ''}
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
