import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface DataQualityIssue {
  id: string;
  category: 'references' | 'duplicates' | 'pricing';
  severity: 'critical' | 'warning' | 'info';
  recordId: string;
  explanation: string;
  remediation: string;
}

interface DataQualityResponse {
  totalIssues: number;
  bySeverity: { critical: number; warning: number; info: number };
  byCategory: { references: number; duplicates: number; pricing: number };
  issues: DataQualityIssue[];
}

export function DataQualityChecks({ resortId }: { resortId?: string }) {
  const [data, setData] = useState<DataQualityResponse | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (resortId) params.set('resortId', resortId);
        if (categoryFilter) params.set('category', categoryFilter);
        if (severityFilter) params.set('severity', severityFilter);
        const res = await apiRequest<DataQualityResponse>(
          `/manager/data-quality?${params.toString()}`
        );
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to run data-quality checks.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [resortId, categoryFilter, severityFilter]);

  return (
    <div id="data-quality" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Manager Data-Quality Checks
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Read-only integrity checks across rooms, categories, bookings, and pricing rules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">All Categories</option>
            <option value="references">Invalid References</option>
            <option value="duplicates">Duplicate Identifiers</option>
            <option value="pricing">Pricing Inconsistencies</option>
          </select>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">All Severities</option>
            <option value="critical">Critical</option>
            <option value="warning">Warning</option>
            <option value="info">Informational</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-32 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data || data.issues.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No data-quality issues detected for your resort.
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-3">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Total Issues</p>
              <p className="mt-1 text-lg font-bold text-[#0F2926]">{data.totalIssues}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3">
              <p className="text-[10px] font-semibold uppercase text-rose-700">Critical</p>
              <p className="mt-1 text-lg font-bold text-rose-900">{data.bySeverity.critical}</p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
              <p className="text-[10px] font-semibold uppercase text-amber-700">Warning</p>
              <p className="mt-1 text-lg font-bold text-amber-900">{data.bySeverity.warning}</p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-3">
              <p className="text-[10px] font-semibold uppercase text-sky-700">Informational</p>
              <p className="mt-1 text-lg font-bold text-sky-900">{data.bySeverity.info}</p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase text-stone-500">
                  <th className="py-2 pr-2">Severity</th>
                  <th className="py-2 px-2">Category</th>
                  <th className="py-2 px-2">Record ID</th>
                  <th className="py-2 px-2">Explanation</th>
                  <th className="py-2 pl-2">Remediation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.issues.map((issue) => (
                  <tr key={issue.id} className="hover:bg-[#FAF8F5]">
                    <td className="py-2 pr-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          issue.severity === 'critical'
                            ? 'bg-rose-100 text-rose-800'
                            : issue.severity === 'warning'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {issue.severity}
                      </span>
                    </td>
                    <td className="py-2 px-2 capitalize text-stone-600">{issue.category}</td>
                    <td className="py-2 px-2 font-mono text-[11px] text-stone-600">
                      {issue.recordId}
                    </td>
                    <td className="py-2 px-2 text-[#0F2926]">{issue.explanation}</td>
                    <td className="py-2 pl-2 text-stone-500">{issue.remediation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
