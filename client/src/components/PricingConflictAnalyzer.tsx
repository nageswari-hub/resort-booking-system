import { useEffect, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { RoomType } from '../types';

interface RuleSummary {
  id: string;
  title: string;
  scope: string;
  startDate: string;
  endDate: string;
  active: boolean;
  multiplier: number;
  fixedAdjustment: number;
}

interface PricingConflict {
  ruleA: RuleSummary;
  ruleB: RuleSummary;
  severity: 'high' | 'medium' | 'low';
  reason: string;
  precedenceNote: string;
}

interface ConflictsResponse {
  totalRulesAnalyzed: number;
  conflicts: PricingConflict[];
}

export function PricingConflictAnalyzer({
  resortId,
  roomTypes,
}: {
  resortId?: string;
  roomTypes: RoomType[];
}) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused' | 'expired'>('all');
  const [roomTypeId, setRoomTypeId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [data, setData] = useState<ConflictsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (startDate && endDate && startDate > endDate) {
      setError('Start date must be before or equal to end date.');
      setLoading(false);
      return;
    }

    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ status: statusFilter });
        if (resortId) params.set('resortId', resortId);
        if (roomTypeId) params.set('roomTypeId', roomTypeId);
        if (startDate && endDate) {
          params.set('startDate', startDate);
          params.set('endDate', endDate);
        }
        const res = await apiRequest<ConflictsResponse>(
          `/manager/pricing-conflicts?${params.toString()}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to analyze pricing conflicts.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [resortId, statusFilter, roomTypeId, startDate, endDate]);

  return (
    <div id="pricing-conflicts" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Pricing-Rule Conflict Analyzer
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Detects overlapping seasonal pricing rules without modifying stored rates.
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
              setStatusFilter(e.target.value as 'all' | 'active' | 'paused' | 'expired')
            }
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="expired">Expired</option>
          </select>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-28 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data || data.conflicts.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No overlapping pricing-rule conflicts detected ({data?.totalRulesAnalyzed ?? 0} rules analyzed).
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {data.conflicts.map((c, idx) => (
            <div
              key={`${c.ruleA.id}-${c.ruleB.id}-${idx}`}
              className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    c.severity === 'high'
                      ? 'bg-rose-100 text-rose-800'
                      : c.severity === 'medium'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-stone-200 text-stone-700'
                  }`}
                >
                  {c.severity} severity
                </span>
                <span className="text-[11px] font-medium text-stone-600">{c.reason}</span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 text-xs">
                <div className="rounded-xl border border-stone-200 bg-white p-2.5">
                  <p className="font-bold text-[#0F2926]">{c.ruleA.title}</p>
                  <p className="text-[11px] text-stone-500">
                    {c.ruleA.scope} • {c.ruleA.startDate} → {c.ruleA.endDate} • ×{c.ruleA.multiplier}
                  </p>
                </div>
                <div className="rounded-xl border border-stone-200 bg-white p-2.5">
                  <p className="font-bold text-[#0F2926]">{c.ruleB.title}</p>
                  <p className="text-[11px] text-stone-500">
                    {c.ruleB.scope} • {c.ruleB.startDate} → {c.ruleB.endDate} • ×{c.ruleB.multiplier}
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-stone-600">{c.precedenceNote}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
