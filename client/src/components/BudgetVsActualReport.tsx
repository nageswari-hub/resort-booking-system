import { useEffect, useState } from 'react';
import { Scale } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatCurrencyExact } from '../lib/format';

interface BudgetRow {
  category: string;
  type: 'revenue' | 'expense';
  configuredBudget: number;
  recordedActual: number;
  varianceAmount: number;
  variancePercent: number | null;
}

interface BudgetReportResponse {
  periodType: 'monthly' | 'quarterly';
  periodKey: string;
  actualRevenue: number;
  actualExpenses: number;
  netOperatingPosition: number;
  rows: BudgetRow[];
}

export function BudgetVsActualReport({ resortId }: { resortId?: string }) {
  const now = new Date();
  const defaultMonth = now.toISOString().slice(0, 7);
  const defaultQuarter = `${now.getUTCFullYear()}-Q${Math.floor(now.getUTCMonth() / 3) + 1}`;

  const [periodType, setPeriodType] = useState<'monthly' | 'quarterly'>('monthly');
  const [periodKey, setPeriodKey] = useState(defaultMonth);
  const [data, setData] = useState<BudgetReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [category, setCategory] = useState('maintenance');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [saving, setSaving] = useState(false);

  const loadReport = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ periodType, periodKey });
      if (resortId) params.set('resortId', resortId);
      const res = await apiRequest<BudgetReportResponse>(
        `/manager/budget-report?${params.toString()}`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load budget report.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, [resortId, periodType, periodKey]);

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsed = Number(budgetAmount);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setError('Budget amount must be 0 or greater.');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/manager/budgets', {
        method: 'PUT',
        body: JSON.stringify({
          periodType,
          periodKey,
          category,
          budgetAmount: parsed,
          currency: 'USD',
        }),
      });
      setBudgetAmount('');
      await loadReport();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save budget.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div id="budget-report" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Budget vs. Actual Report
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Configured budgets compared against recorded booking revenue and operating expenses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={periodType}
            onChange={(e) => {
              const next = e.target.value as 'monthly' | 'quarterly';
              setPeriodType(next);
              setPeriodKey(next === 'monthly' ? defaultMonth : defaultQuarter);
            }}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
          </select>
          <input
            type="text"
            value={periodKey}
            onChange={(e) => setPeriodKey(e.target.value)}
            placeholder={periodType === 'monthly' ? 'YYYY-MM' : 'YYYY-Q1'}
            className="w-28 rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
          />
        </div>
      </div>

      <form onSubmit={handleSaveBudget} className="mt-4 grid gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 sm:grid-cols-4">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        >
          <option value="revenue">Revenue Target</option>
          <option value="maintenance">Maintenance</option>
          <option value="housekeeping">Housekeeping</option>
          <option value="utilities">Utilities</option>
          <option value="salaries">Salaries</option>
          <option value="supplies">Supplies</option>
          <option value="other">Other</option>
        </select>
        <input
          type="number"
          min="0"
          step="0.01"
          required
          value={budgetAmount}
          onChange={(e) => setBudgetAmount(e.target.value)}
          placeholder="Configured Budget ($)"
          className="sm:col-span-2 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
        />
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save Budget'}
        </button>
      </form>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-32 animate-pulse rounded-2xl bg-stone-100" />
      ) : !data ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No budget or actual data for this period.
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Recorded Revenue</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">
                {formatCurrencyExact(data.actualRevenue)}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Recorded Expenses</p>
              <p className="mt-1 text-xl font-bold text-[#0F2926]">
                {formatCurrencyExact(data.actualExpenses)}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4">
              <p className="text-[10px] font-semibold uppercase text-stone-500">Net Operating Position</p>
              <p
                className={`mt-1 text-xl font-bold ${
                  data.netOperatingPosition >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {formatCurrencyExact(data.netOperatingPosition)}
              </p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase text-stone-500">
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 px-2 text-right">Configured Budget</th>
                  <th className="py-2 px-2 text-right">Recorded Actual</th>
                  <th className="py-2 pl-2 text-right">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {data.rows.map((r) => (
                  <tr key={r.category} className="hover:bg-[#FAF8F5]">
                    <td className="py-2 pr-3 font-semibold capitalize text-[#0F2926]">{r.category}</td>
                    <td className="py-2 px-2 text-right">{formatCurrencyExact(r.configuredBudget)}</td>
                    <td className="py-2 px-2 text-right font-semibold">
                      {formatCurrencyExact(r.recordedActual)}
                    </td>
                    <td className="py-2 pl-2 text-right font-semibold">
                      {formatCurrencyExact(r.varianceAmount)}
                      {r.variancePercent !== null ? ` (${r.variancePercent}%)` : ''}
                    </td>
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
