import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface AuditLogEntry {
  _id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorName?: string;
  actorRole?: string;
  details?: string;
  createdAt: string;
}

interface AuditViewerResponse {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  logs: AuditLogEntry[];
}

export function ResortAuditViewer({ resortId }: { resortId?: string }) {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [entityType, setEntityType] = useState('');
  const [actionSearch, setActionSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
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
        const params = new URLSearchParams({ page: String(page), limit: '20' });
        if (resortId) params.set('resortId', resortId);
        if (entityType) params.set('entityType', entityType);
        if (actionSearch.trim()) params.set('action', actionSearch.trim());
        if (startDate && endDate) {
          params.set('startDate', startDate);
          params.set('endDate', endDate);
        }
        const res = await apiRequest<AuditViewerResponse>(`/manager/audit-logs?${params.toString()}`);
        if (active) {
          setLogs(res.logs);
          setTotalPages(res.totalPages || 1);
          setTotal(res.total || 0);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load audit logs.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [resortId, page, entityType, actionSearch, startDate, endDate]);

  return (
    <div id="audit-viewer" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Resort Operational Audit Viewer
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Read-only operational audit trail for your resort ({total} events).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={actionSearch}
            onChange={(e) => {
              setPage(1);
              setActionSearch(e.target.value);
            }}
            placeholder="Search action..."
            className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
          />
          <select
            value={entityType}
            onChange={(e) => {
              setPage(1);
              setEntityType(e.target.value);
            }}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">All Categories</option>
            <option value="RoomType">Room Category</option>
            <option value="Room">Room</option>
            <option value="PricingRule">Pricing Rule</option>
            <option value="ResortEvent">Resort Event</option>
            <option value="RateTemplate">Rate Template</option>
            <option value="OccupancyThreshold">Occupancy Threshold</option>
            <option value="RosterChangeRequest">Roster Request</option>
          </select>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setPage(1);
              setStartDate(e.target.value);
            }}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setPage(1);
              setEndDate(e.target.value);
            }}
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
        <div className="mt-4 h-32 animate-pulse rounded-2xl bg-stone-100" />
      ) : logs.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No audit events match your filters.
        </div>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase text-stone-500">
                  <th className="py-2 pr-3">Timestamp</th>
                  <th className="py-2 px-2">Actor</th>
                  <th className="py-2 px-2">Action</th>
                  <th className="py-2 px-2">Resource</th>
                  <th className="py-2 pl-2">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-[#FAF8F5]">
                    <td className="py-2 pr-3 text-stone-500 whitespace-nowrap">
                      {log.createdAt.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2 px-2 font-medium text-[#0F2926]">
                      {log.actorName || log.actorRole || 'Manager'}
                    </td>
                    <td className="py-2 px-2 font-mono text-[11px] text-[#0F2926]">{log.action}</td>
                    <td className="py-2 px-2 text-stone-600">{log.entityType}</td>
                    <td className="py-2 pl-2 text-stone-600">{log.details || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-stone-200 pt-3 text-xs">
            <span className="text-stone-500">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-full border border-stone-300 p-1.5 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-full border border-stone-300 p-1.5 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
