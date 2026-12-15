import { useEffect, useState } from 'react';
import { Bookmark, Play, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { toDateInputValue } from '../lib/format';

interface ReportPresetItem {
  _id: string;
  name: string;
  description: string;
  reportType: string;
  filters: { startDate?: string; endDate?: string; roomTypeId?: string };
  updatedAt: string;
}

export function SavedReportPresets({
  resortId,
  onLoadPreset,
}: {
  resortId?: string;
  onLoadPreset?: (preset: ReportPresetItem) => void;
}) {
  const [presets, setPresets] = useState<ReportPresetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [reportType, setReportType] = useState('revenue_trends');
  const [startDate, setStartDate] = useState(toDateInputValue(-29));
  const [endDate, setEndDate] = useState(toDateInputValue(0));
  const [saving, setSaving] = useState(false);

  const loadPresets = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = resortId ? `?resortId=${resortId}` : '';
      const res = await apiRequest<{ presets: ReportPresetItem[] }>(`/manager/report-presets${qs}`);
      setPresets(res.presets);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load saved report presets.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPresets();
  }, [resortId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (name.trim().length < 2) {
      setError('Preset name must be at least 2 characters.');
      return;
    }
    if (startDate && endDate && startDate > endDate) {
      setError('Start date must be before or equal to end date.');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/manager/report-presets', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          reportType,
          filters: { startDate, endDate },
        }),
      });
      setName('');
      setDescription('');
      await loadPresets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save report preset.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, presetName: string) => {
    if (!window.confirm(`Delete saved preset "${presetName}"?`)) return;
    setError('');
    try {
      await apiRequest(`/manager/report-presets/${id}`, { method: 'DELETE' });
      await loadPresets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete preset.');
    }
  };

  return (
    <div id="saved-reports" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex items-center gap-2">
        <Bookmark className="h-5 w-5 text-[#9E7840]" />
        <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
          Saved Manager Report Presets
        </h2>
      </div>
      <p className="mt-0.5 text-xs text-stone-500">
        Save and restore validated report filter configurations.
      </p>

      <form onSubmit={handleSave} className="mt-4 grid gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 sm:grid-cols-5">
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Preset name"
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
        />
        <select
          value={reportType}
          onChange={(e) => setReportType(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        >
          <option value="revenue_trends">Revenue Trends</option>
          <option value="pickup_pace">Booking Pickup Pace</option>
          <option value="room_type_perf">Room-Type Performance</option>
          <option value="cancellation_analytics">Cancellation Analytics</option>
          <option value="lead_time">Lead-Time Segmentation</option>
          <option value="service_analytics">Service-Request Analytics</option>
          <option value="ticket_workload">Ticket Workload</option>
          <option value="housekeeping_metrics">Housekeeping Metrics</option>
        </select>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        />
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Preset'}
        </button>
      </form>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-24 animate-pulse rounded-2xl bg-stone-100" />
      ) : presets.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No saved report presets yet.
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {presets.map((p) => (
            <div
              key={p._id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-2.5 text-xs"
            >
              <div>
                <p className="font-bold text-[#0F2926]">{p.name}</p>
                <p className="text-[11px] text-stone-500">
                  {p.reportType.replace(/_/g, ' ')} • {p.filters.startDate || '—'} →{' '}
                  {p.filters.endDate || '—'} • Saved {p.updatedAt.slice(0, 10)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onLoadPreset?.(p)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#0F2926] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                >
                  <Play className="h-3 w-3" />
                  Load
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p._id, p.name)}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
