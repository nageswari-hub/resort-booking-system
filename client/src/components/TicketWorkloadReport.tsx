import { useEffect, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface PriorityWorkload {
  priority: string;
  count: number;
  resolvedCount: number;
  avgCompletionHours: number;
  medianCompletionHours: number;
}

interface TicketWorkloadResponse {
  startDate: string;
  endDate: string;
  workloadRule: string;
  totalTickets: number;
  overallAvgCompletionHours: number;
  overallMedianCompletionHours: number;
  byPriority: PriorityWorkload[];
  byStatus: Array<{ status: string; count: number }>;
  daily: Array<{ date: string; count: number }>;
}

export function TicketWorkloadReport({ resortId }: { resortId?: string }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 29);

  const [startDate, setStartDate] = useState(thirtyDaysAgo.toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(todayStr);
  const [data, setData] = useState<TicketWorkloadResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (startDate > endDate) {
      setError('Start date must be before or equal to end date.');
      setLoading(false);
      return;
    }

    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams({ startDate, endDate });
        if (resortId) params.set('resortId', resortId);
        const res = await apiRequest<TicketWorkloadResponse>(
          `/manager/ticket-workload?${params.toString()}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load ticket workload report.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [resortId, startDate, endDate]);

  const maxDaily = data?.daily.length ? Math.max(...data.daily.map((d) => d.count), 1) : 1;

  return (
    <div id="ticket-workload" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Ticket Workload Report
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Ticket volume by priority & status, with average and median completion times (hours).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
          />
          <span className="text-xs text-stone-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
          />
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-40 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data || data.totalTickets === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No tickets recorded in this date range.
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Total Tickets</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">{data.totalTickets}</p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Avg Completion Time</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">
                {data.overallAvgCompletionHours} hrs
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Median Completion Time</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">
                {data.overallMedianCompletionHours} hrs
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">
                By Priority
              </p>
              <table className="mt-2 w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase text-stone-500">
                    <th className="py-1.5 pr-2">Priority</th>
                    <th className="py-1.5 px-2 text-center">Tickets</th>
                    <th className="py-1.5 px-2 text-center">Avg (hrs)</th>
                    <th className="py-1.5 pl-2 text-center">Median (hrs)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/70">
                  {data.byPriority.map((p) => (
                    <tr key={p.priority}>
                      <td className="py-1.5 pr-2 font-semibold capitalize text-[#0F2926]">{p.priority}</td>
                      <td className="py-1.5 px-2 text-center">{p.count}</td>
                      <td className="py-1.5 px-2 text-center">{p.avgCompletionHours}</td>
                      <td className="py-1.5 pl-2 text-center">{p.medianCompletionHours}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-[#0F2926]">
                Daily Ticket Volume
              </p>
              <div className="mt-3 flex h-28 items-end gap-1 overflow-x-auto pb-1">
                {data.daily.map((d) => {
                  const pct = Math.max(8, Math.round((d.count / maxDaily) * 100));
                  return (
                    <div
                      key={d.date}
                      className="flex min-w-[16px] flex-1 flex-col items-center gap-1"
                      title={`${d.date}: ${d.count} tickets`}
                    >
                      <div style={{ height: `${pct}%` }} className="w-full rounded-t bg-[#9E7840]" />
                      <span className="text-[9px] text-stone-500">{d.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
