import { useEffect, useState } from 'react';
import { CalendarClock, Pencil, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface StaffOption {
  _id: string;
  fullName: string;
}

interface DutyScheduleItem {
  _id: string;
  staffUserId: { _id: string; fullName: string } | string;
  department: 'front_desk' | 'housekeeping' | 'concierge' | 'maintenance' | 'dining';
  dutyDate: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  status: 'scheduled' | 'cancelled';
}

export function DepartmentDutySchedule({ resortId }: { resortId?: string }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [schedules, setSchedules] = useState<DutyScheduleItem[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [staffFilter, setStaffFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [staffUserId, setStaffUserId] = useState('');
  const [department, setDepartment] = useState<'front_desk' | 'housekeeping' | 'concierge' | 'maintenance' | 'dining'>('front_desk');
  const [dutyDate, setDutyDate] = useState(todayStr);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('16:00');
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = resortId ? `?resortId=${resortId}` : '';
      const [schedRes, rosterRes] = await Promise.all([
        apiRequest<{ schedules: DutyScheduleItem[] }>(`/manager/duty-schedules${qs}`),
        apiRequest<{ staff: StaffOption[] }>(`/manager/staff-roster${qs}`),
      ]);
      setSchedules(schedRes.schedules);
      setStaff(rosterRes.staff);
      if (!staffUserId && rosterRes.staff.length > 0) {
        setStaffUserId(rosterRes.staff[0]._id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load duty schedules.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [resortId]);

  const resetForm = () => {
    setEditingId(null);
    setDepartment('front_desk');
    setDutyDate(todayStr);
    setStartTime('08:00');
    setEndTime('16:00');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!staffUserId) {
      setError('Please select a staff member.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = { staffUserId, department, dutyDate, startTime, endTime };
      if (editingId) {
        await apiRequest(`/manager/duty-schedules/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/manager/duty-schedules', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      resetForm();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save duty schedule.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    setError('');
    try {
      await apiRequest(`/manager/duty-schedules/${id}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel schedule.');
    }
  };

  const filtered = schedules.filter((s) => {
    const sid = typeof s.staffUserId === 'object' && s.staffUserId ? s.staffUserId._id : s.staffUserId;
    if (departmentFilter && s.department !== departmentFilter) return false;
    if (staffFilter && sid !== staffFilter) return false;
    return true;
  });

  return (
    <div id="duty-schedule" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-[#9E7840]" />
            <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
              Department Duty Schedule
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-stone-500">
            Resort Timezone: <span className="font-semibold text-[#0F2926]">UTC</span> • Overnight shifts supported automatically when end time ≤ start time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">All Departments</option>
            <option value="front_desk">Front Desk</option>
            <option value="housekeeping">Housekeeping</option>
            <option value="concierge">Concierge</option>
            <option value="maintenance">Maintenance</option>
            <option value="dining">Dining</option>
          </select>
          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">All Staff</option>
            {staff.map((s) => (
              <option key={s._id} value={s._id}>
                {s.fullName}
              </option>
            ))}
          </select>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 grid gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] p-4 sm:grid-cols-6">
        <select
          value={staffUserId}
          onChange={(e) => setStaffUserId(e.target.value)}
          className="sm:col-span-2 rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        >
          {staff.map((s) => (
            <option key={s._id} value={s._id}>
              {s.fullName}
            </option>
          ))}
        </select>
        <select
          value={department}
          onChange={(e) =>
            setDepartment(
              e.target.value as 'front_desk' | 'housekeeping' | 'concierge' | 'maintenance' | 'dining'
            )
          }
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        >
          <option value="front_desk">Front Desk</option>
          <option value="housekeeping">Housekeeping</option>
          <option value="concierge">Concierge</option>
          <option value="maintenance">Maintenance</option>
          <option value="dining">Dining</option>
        </select>
        <input
          type="date"
          required
          value={dutyDate}
          onChange={(e) => setDutyDate(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        />
        <input
          type="time"
          required
          value={startTime}
          onChange={(e) => setStartTime(e.target.value)}
          className="rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
        />
        <div className="flex gap-1.5">
          <input
            type="time"
            required
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className="flex-1 rounded-xl border border-stone-300 bg-white px-2.5 py-2 text-xs"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-[#0F2926] px-3 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            {submitting ? '...' : editingId ? 'Save' : 'Add'}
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
      ) : filtered.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No duty schedules found.
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {filtered.map((s) => {
            const staffName =
              typeof s.staffUserId === 'object' && s.staffUserId ? s.staffUserId.fullName : 'Staff';
            return (
              <div
                key={s._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-2.5 text-xs"
              >
                <div>
                  <p className="font-bold text-[#0F2926]">
                    {staffName} • <span className="capitalize">{s.department.replace('_', ' ')}</span>
                  </p>
                  <p className="text-[11px] text-stone-500">
                    {s.dutyDate} • {s.startTime}–{s.endTime} UTC
                    {s.isOvernight ? ' (Overnight)' : ''} • {s.status}
                  </p>
                </div>
                {s.status === 'scheduled' && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(s._id);
                        setStaffUserId(
                          typeof s.staffUserId === 'object' && s.staffUserId
                            ? s.staffUserId._id
                            : s.staffUserId
                        );
                        setDepartment(s.department);
                        setDutyDate(s.dutyDate);
                        setStartTime(s.startTime);
                        setEndTime(s.endTime);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F2926] cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCancel(s._id)}
                      className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
