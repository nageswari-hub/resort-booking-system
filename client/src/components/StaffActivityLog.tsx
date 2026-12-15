import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { formatDateShort } from '../lib/format';

const actions = {
  GUEST_CHECKED_IN: 'Check-in',
  GUEST_CHECKED_OUT: 'Checkout',
  ROOM_STATUS_UPDATED: 'Housekeeping update',
  CLEANING_ASSIGNED: 'Cleaning assigned',
  CLEANING_REASSIGNED: 'Cleaning reassigned',
  SERVICE_REQUEST_CREATED: 'Ticket created',
  SERVICE_TICKET_UPDATED: 'Ticket updated',
};

interface ActivityPage {
  events: Array<{
    _id: string;
    action: keyof typeof actions;
    details: string;
    actor: string | null;
    createdAt: string;
  }>;
  hasMore: boolean;
}

export function StaffActivityLog({ resortId }: { resortId: string }) {
  const [type, setType] = useState('');
  const [date, setDate] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ActivityPage | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ resortId, page: String(page) });
    if (type) params.set('type', type);
    if (date) params.set('date', date);
    setResult(null);
    setError('');
    apiRequest<ActivityPage>(`/staff/activity?${params}`)
      .then(data => { if (active) setResult(data); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [resortId, type, date, page]);

  return (
    <section aria-label="Operational activity log" className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 text-sm text-[#0F2926] shadow-xs">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-lg font-semibold">Operational activity</h2>
        <select aria-label="Activity type" value={type} onChange={e => { setType(e.target.value); setPage(1); }}
          className="rounded-full border border-stone-300 px-4 py-2">
          <option value="">All activities</option>
          <option value="check-in">Check-ins</option>
          <option value="checkout">Checkouts</option>
          <option value="housekeeping">Housekeeping</option>
          <option value="ticket">Service tickets</option>
        </select>
        <label>Date (UTC)
          <input type="date" value={date} onChange={e => { setDate(e.target.value); setPage(1); }}
            className="ml-2 rounded-full border border-stone-300 px-3 py-2" />
        </label>
        {(date || type) && <button className="cursor-pointer font-semibold" onClick={() => {
          setDate(''); setType(''); setPage(1);
        }}>Clear filters</button>}
      </div>
      {error ? <p role="alert" className="mt-4 text-rose-700">{error}</p> : !result?.events.length ? (
        <p className="mt-4 text-stone-600">{result ? 'No recorded activity matches these filters.' : 'Loading activity…'}</p>
      ) : (
        <ol className="mt-4 divide-y divide-stone-100">
          {result.events.map(event => (
            <li key={event._id} className="grid gap-1 border-t border-stone-100 py-3 md:grid-cols-[12rem_11rem_1fr_10rem] md:gap-4">
              <time className="text-xs text-stone-600" dateTime={event.createdAt}>
                {formatDateShort(event.createdAt)} · {event.createdAt.slice(11, 19)} UTC
              </time>
              <strong>{actions[event.action]}</strong>
              <span className="break-words text-stone-600">{event.details}</span>
              <span className="font-medium md:text-right">{event.actor || 'Name unavailable'}</span>
            </li>
          ))}
        </ol>
      )}
      {result && (page > 1 || result.hasMore) && (
        <div className="mt-3 flex justify-end gap-4">
          <button disabled={page === 1} onClick={() => setPage(page - 1)} className="disabled:opacity-40">Previous</button>
          <span>Page {page}</span>
          <button disabled={!result.hasMore} onClick={() => setPage(page + 1)} className="disabled:opacity-40">Next</button>
        </div>
      )}
    </section>
  );
}
