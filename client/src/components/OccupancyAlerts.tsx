import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface AlertRow {
  key: string;
  roomTypeId: string;
  roomTypeName: string;
  date: string;
  sellableRooms: number;
  bookedRooms: number;
  occupancyPercent: number;
  status: 'critical' | 'warning' | 'resolved';
}

interface OccupancyAlertsResponse {
  threshold: {
    warningThresholdPercent: number;
    criticalThresholdPercent: number;
    enabled: boolean;
  };
  currentOccupancyPercent: number;
  alerts: AlertRow[];
}

export function OccupancyAlerts({ resortId }: { resortId?: string }) {
  const [data, setData] = useState<OccupancyAlertsResponse | null>(null);
  const [warningPct, setWarningPct] = useState('80');
  const [criticalPct, setCriticalPct] = useState('95');
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadAlerts = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = resortId ? `?resortId=${resortId}` : '';
      const res = await apiRequest<OccupancyAlertsResponse>(`/manager/occupancy-alerts${qs}`);
      setData(res);
      setWarningPct(String(res.threshold.warningThresholdPercent));
      setCriticalPct(String(res.threshold.criticalThresholdPercent));
      setEnabled(res.threshold.enabled);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load occupancy alerts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAlerts();
  }, [resortId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const w = Number(warningPct);
    const c = Number(criticalPct);
    if (!Number.isFinite(w) || w < 1 || w > 100 || !Number.isFinite(c) || c < 1 || c > 100) {
      setError('Thresholds must be between 1 and 100.');
      return;
    }
    if (w > c) {
      setError('Warning threshold cannot exceed critical threshold.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/manager/occupancy-alerts/threshold', {
        method: 'PUT',
        body: JSON.stringify({
          resortId,
          warningThresholdPercent: w,
          criticalThresholdPercent: c,
          enabled,
        }),
      });
      setSuccess('Occupancy thresholds updated.');
      await loadAlerts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save thresholds.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div id="occupancy-alerts" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Occupancy Threshold Alerts
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Current resort occupancy: <span className="font-bold text-[#0F2926]">{data?.currentOccupancyPercent ?? 0}%</span> (based on sellable rooms today).
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="mt-4 grid gap-3 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 sm:grid-cols-4">
        <div>
          <label className="block text-[10px] font-semibold uppercase text-stone-500">Warning %</label>
          <input
            type="number"
            min={1}
            max={100}
            value={warningPct}
            onChange={(e) => setWarningPct(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs"
          />
        </div>
        <div>
          <label className="block text-[10px] font-semibold uppercase text-stone-500">Critical %</label>
          <input
            type="number"
            min={1}
            max={100}
            value={criticalPct}
            onChange={(e) => setCriticalPct(e.target.value)}
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs"
          />
        </div>
        <div className="flex items-end">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer pb-1.5">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="rounded border-stone-300 text-[#0F2926]"
            />
            Alerts Enabled
          </label>
        </div>
        <div className="flex items-end justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-[#0F2926] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#173D38] disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Thresholds'}
          </button>
        </div>
      </form>

      {error && (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
          {success}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-24 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data || data.alerts.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No room categories found for occupancy alert evaluation.
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {data.alerts.map((a) => (
            <div
              key={a.key}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-2.5 text-xs"
            >
              <div>
                <p className="font-bold text-[#0F2926]">{a.roomTypeName}</p>
                <p className="text-[11px] text-stone-500">
                  {a.bookedRooms}/{a.sellableRooms} sellable rooms booked ({a.occupancyPercent}%) • {a.date}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                  a.status === 'critical'
                    ? 'bg-rose-100 text-rose-800'
                    : a.status === 'warning'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {a.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
