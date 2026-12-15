import { useEffect, useState } from 'react';
import { Users } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface StaffMember {
  _id: string;
  fullName: string;
  email: string;
  role: string;
  isActive?: boolean;
  phone?: string;
}

interface RosterRequestItem {
  _id: string;
  staffUserId: { _id: string; fullName: string; email: string } | string;
  requestType: 'shift_change' | 'department_transfer' | 'status_change';
  details: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export function StaffRosterManagement({ resortId }: { resortId?: string }) {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [requests, setRequests] = useState<RosterRequestItem[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [requestType, setRequestType] = useState<'shift_change' | 'department_transfer' | 'status_change'>('shift_change');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadRoster = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = resortId ? `?resortId=${resortId}` : '';
      const res = await apiRequest<{ staff: StaffMember[]; requests: RosterRequestItem[] }>(
        `/manager/staff-roster${qs}`
      );
      setStaff(res.staff);
      setRequests(res.requests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load staff roster.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRoster();
  }, [resortId]);

  const filteredStaff = staff.filter((s) => {
    const matchesSearch =
      s.fullName.toLowerCase().includes(search.trim().toLowerCase()) ||
      s.email.toLowerCase().includes(search.trim().toLowerCase());
    const active = s.isActive !== false;
    const matchesStatus =
      statusFilter === 'all' || (statusFilter === 'active' ? active : !active);
    return matchesSearch && matchesStatus;
  });

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff) return;
    setError('');
    if (details.trim().length < 5) {
      setError('Please provide at least 5 characters explaining the roster change.');
      return;
    }
    if (!window.confirm(`Submit ${requestType.replace('_', ' ')} request for ${selectedStaff.fullName}?`)) {
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest('/manager/staff-roster/requests', {
        method: 'POST',
        body: JSON.stringify({
          staffUserId: selectedStaff._id,
          requestType,
          details: details.trim(),
        }),
      });
      setSelectedStaff(null);
      setDetails('');
      await loadRoster();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit roster request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div id="staff-roster" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Staff Roster Management
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            View resort staff and submit roster-change requests for approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff..."
            className="rounded-xl border border-stone-300 px-3 py-1.5 text-xs"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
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
      ) : filteredStaff.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No eligible staff members match your filters.
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {filteredStaff.map((s) => (
            <div
              key={s._id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-2.5 text-xs"
            >
              <div>
                <p className="font-bold text-[#0F2926]">{s.fullName}</p>
                <p className="text-[11px] text-stone-500">
                  {s.email} • {s.role} • {s.isActive !== false ? 'Active' : 'Inactive'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStaff(s)}
                className="rounded-full border border-[#0F2926] bg-white px-3 py-1 text-[11px] font-semibold text-[#0F2926] hover:bg-stone-100 cursor-pointer"
              >
                Request Change
              </button>
            </div>
          ))}
        </div>
      )}

      {selectedStaff && (
        <form
          onSubmit={handleSubmitRequest}
          className="mt-4 space-y-3 rounded-2xl border border-[#0F2926]/20 bg-[#FAF8F5] p-4"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#0F2926]">
              Roster Change Request: {selectedStaff.fullName}
            </p>
            <button
              type="button"
              onClick={() => setSelectedStaff(null)}
              className="text-xs text-stone-500 cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <select
              value={requestType}
              onChange={(e) =>
                setRequestType(
                  e.target.value as 'shift_change' | 'department_transfer' | 'status_change'
                )
              }
              className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="shift_change">Shift Change</option>
              <option value="department_transfer">Department Transfer</option>
              <option value="status_change">Status Change</option>
            </select>
            <input
              type="text"
              required
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Reason / details..."
              className="sm:col-span-2 rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-full bg-[#0F2926] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            {submitting ? 'Submitting...' : 'Submit Request'}
          </button>
        </form>
      )}

      {requests.length > 0 && (
        <div className="mt-5 space-y-2 border-t border-stone-200 pt-4">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
            Recent Roster Requests ({requests.length})
          </p>
          {requests.map((r) => {
            const staffName =
              typeof r.staffUserId === 'object' && r.staffUserId
                ? r.staffUserId.fullName
                : 'Staff';
            return (
              <div
                key={r._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#0F2926]">
                    {staffName} — {r.requestType.replace('_', ' ')}
                  </p>
                  <p className="text-[11px] text-stone-500">{r.details}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    r.status === 'approved'
                      ? 'bg-emerald-100 text-emerald-800'
                      : r.status === 'rejected'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {r.status}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
