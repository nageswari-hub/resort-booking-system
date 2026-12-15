import { useEffect, useState } from 'react';
import { CalendarDays, Pencil, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface ResortEventItem {
  _id: string;
  resortId: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
}

export function ResortEventCalendar({ resortId }: { resortId?: string }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const thirtyDaysLater = new Date();
  thirtyDaysLater.setUTCDate(thirtyDaysLater.getUTCDate() + 30);

  const [filterStart, setFilterStart] = useState(todayStr);
  const [filterEnd, setFilterEnd] = useState(thirtyDaysLater.toISOString().slice(0, 10));
  const [events, setEvents] = useState<ResortEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadEvents = async () => {
    if (filterStart > filterEnd) {
      setError('Filter start date must be before or equal to end date.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ startDate: filterStart, endDate: filterEnd });
      if (resortId) params.set('resortId', resortId);
      const res = await apiRequest<{ events: ResortEventItem[] }>(`/manager/events?${params.toString()}`);
      setEvents(res.events);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load resort events.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, [resortId, filterStart, filterEnd]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setStartDate(todayStr);
    setEndDate(todayStr);
    setFormError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (title.trim().length < 2) {
      setFormError('Event title must be at least 2 characters.');
      return;
    }
    if (startDate > endDate) {
      setFormError('Start date must be before or equal to end date.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        await apiRequest(`/manager/events/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            startDate,
            endDate,
          }),
        });
      } else {
        await apiRequest('/manager/events', {
          method: 'POST',
          body: JSON.stringify({
            resortId,
            title: title.trim(),
            description: description.trim(),
            startDate,
            endDate,
          }),
        });
      }
      resetForm();
      await loadEvents();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save event.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError('');
    try {
      await apiRequest(`/manager/events/${id}`, { method: 'DELETE' });
      await loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete event.');
    }
  };

  return (
    <div id="resort-events" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Resort Event Annotations
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Informational local-event calendar (does not modify room rates or pricing rules).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={filterStart}
            onChange={(e) => setFilterStart(e.target.value)}
            className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
          />
          <span className="text-xs text-stone-400">to</span>
          <input
            type="date"
            value={filterEnd}
            onChange={(e) => setFilterEnd(e.target.value)}
            className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
          />
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 grid gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 sm:grid-cols-4">
        {formError && (
          <div className="sm:col-span-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {formError}
          </div>
        )}
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Event title (e.g. Jazz Festival)"
          className="sm:col-span-2 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
        />
        <input
          type="date"
          required
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
        />
        <input
          type="date"
          required
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
        />
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description / notes (optional)"
          className="sm:col-span-3 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
        />
        <div className="flex items-center justify-end gap-2">
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-full border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1 rounded-full bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173D38] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {submitting ? 'Saving...' : editingId ? 'Update' : 'Add Event'}
          </button>
        </div>
      </form>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-28 animate-pulse rounded-2xl bg-stone-100" />
      ) : events.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No resort events annotated for this date range.
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          {events.map((ev) => (
            <div
              key={ev._id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs font-bold text-[#0F2926]">{ev.title}</p>
                  <span className="rounded-full bg-[#0F2926]/10 px-2 py-0.5 text-[10px] font-semibold text-[#0F2926]">
                    Overlaps Period
                  </span>
                </div>
                <p className="text-[11px] text-stone-500">
                  {ev.startDate.slice(0, 10)} → {ev.endDate.slice(0, 10)}
                  {ev.description ? ` • ${ev.description}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(ev._id);
                    setTitle(ev.title);
                    setDescription(ev.description || '');
                    setStartDate(ev.startDate.slice(0, 10));
                    setEndDate(ev.endDate.slice(0, 10));
                    setFormError('');
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F2926] hover:bg-stone-100 cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(ev._id)}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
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
