import { useEffect, useState } from 'react';
import { Pencil, Receipt, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatCurrencyExact } from '../lib/format';

interface ExpenseItem {
  _id: string;
  title: string;
  description: string;
  category: 'maintenance' | 'housekeeping' | 'utilities' | 'salaries' | 'supplies' | 'other';
  amount: number;
  currency: string;
  expenseDate: string;
  recordedBy?: { fullName: string } | string;
  createdAt: string;
}

export function OperatingExpenseLedger({ resortId }: { resortId?: string }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [totalExpenses, setTotalExpenses] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ExpenseItem['category']>('maintenance');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayStr);
  const [submitting, setSubmitting] = useState(false);

  const loadExpenses = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (resortId) params.set('resortId', resortId);
      if (categoryFilter) params.set('category', categoryFilter);
      if (startDate && endDate) {
        params.set('startDate', startDate);
        params.set('endDate', endDate);
      }
      const res = await apiRequest<{ totalExpenses: number; expenses: ExpenseItem[] }>(
        `/manager/expenses?${params.toString()}`
      );
      setExpenses(res.expenses);
      setTotalExpenses(res.totalExpenses);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load expenses.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExpenses();
  }, [resortId, categoryFilter, startDate, endDate]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setCategory('maintenance');
    setAmount('');
    setExpenseDate(todayStr);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const parsedAmount = Number(amount);
    if (title.trim().length < 2) {
      setError('Expense title must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Amount must be greater than 0.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        category,
        amount: parsedAmount,
        currency: 'USD',
        expenseDate,
      };
      if (editingId) {
        await apiRequest(`/manager/expenses/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/manager/expenses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      resetForm();
      await loadExpenses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string, expTitle: string) => {
    if (!window.confirm(`Delete expense "${expTitle}"?`)) return;
    setError('');
    try {
      await apiRequest(`/manager/expenses/${id}`, { method: 'DELETE' });
      await loadExpenses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete expense.');
    }
  };

  return (
    <div id="expense-ledger" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Operating Expense Ledger
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Period Total: <span className="font-bold text-[#0F2926]">{formatCurrencyExact(totalExpenses)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">All Categories</option>
            <option value="maintenance">Maintenance</option>
            <option value="housekeeping">Housekeeping</option>
            <option value="utilities">Utilities</option>
            <option value="salaries">Salaries</option>
            <option value="supplies">Supplies</option>
            <option value="other">Other</option>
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

      <form onSubmit={handleSubmit} className="mt-4 grid gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 sm:grid-cols-6">
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Expense title"
          className="sm:col-span-2 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as ExpenseItem['category'])}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        >
          <option value="maintenance">Maintenance</option>
          <option value="housekeeping">Housekeeping</option>
          <option value="utilities">Utilities</option>
          <option value="salaries">Salaries</option>
          <option value="supplies">Supplies</option>
          <option value="other">Other</option>
        </select>
        <input
          type="number"
          step="0.01"
          min="0.01"
          required
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Amount ($)"
          className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
        />
        <input
          type="date"
          required
          value={expenseDate}
          onChange={(e) => setExpenseDate(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        />
        <button
          type="submit"
          disabled={submitting}
          className="rounded-xl bg-[#0F2926] px-3 py-2 text-xs font-semibold text-white cursor-pointer"
        >
          {submitting ? '...' : editingId ? 'Update' : 'Record'}
        </button>
      </form>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-28 animate-pulse rounded-2xl bg-stone-100" />
      ) : expenses.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No operating expenses recorded.
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-[10px] font-semibold uppercase text-stone-500">
                <th className="py-2 pr-3">Title</th>
                <th className="py-2 px-2">Category</th>
                <th className="py-2 px-2">Date</th>
                <th className="py-2 px-2">Recorded By</th>
                <th className="py-2 px-2 text-right">Amount</th>
                <th className="py-2 pl-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {expenses.map((exp) => {
                const actor =
                  typeof exp.recordedBy === 'object' && exp.recordedBy
                    ? exp.recordedBy.fullName
                    : 'Manager';
                return (
                  <tr key={exp._id} className="hover:bg-[#FAF8F5]">
                    <td className="py-2 pr-3 font-semibold text-[#0F2926]">{exp.title}</td>
                    <td className="py-2 px-2 capitalize text-stone-600">{exp.category}</td>
                    <td className="py-2 px-2 text-stone-600">{exp.expenseDate.slice(0, 10)}</td>
                    <td className="py-2 px-2 text-stone-500">{actor}</td>
                    <td className="py-2 px-2 text-right font-bold text-[#0F2926]">
                      {formatCurrencyExact(exp.amount)}
                    </td>
                    <td className="py-2 pl-2 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(exp._id);
                          setTitle(exp.title);
                          setDescription(exp.description || '');
                          setCategory(exp.category);
                          setAmount(String(exp.amount));
                          setExpenseDate(exp.expenseDate.slice(0, 10));
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
                      >
                        <Pencil className="h-2.5 w-2.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(exp._id, exp.title)}
                        className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
