
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Activity,
  Building2,
  CalendarDays,
  Check,
  Copy,
  Database,
  Plus,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { AdminLayout } from '../components/AdminLayout';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../lib/api';
import { filterResortsByName } from '../lib/resortSearch.js';
import { copyTextToClipboard } from '../lib/clipboard.js';
import { getAdminOverviewStats, getAdminSection } from '../lib/adminOverview.js';
import { getAdminUserStatus } from '../lib/adminUserStatus.js';
import { sortAdminUsers } from '../lib/adminUserFilters.js';
import { adminBookingStatuses, filterAdminBookings } from '../lib/adminBookingFilters.js';
import { formatCurrencyExact, formatDateShort } from '../lib/format';
import { AuditLogItem, Resort, UserRole } from '../types';

interface AdminOverviewResponse {
  resorts: Resort[];
  users: Array<{
    _id: string;
    fullName: string;
    email: string;
    role: UserRole;
    isActive?: boolean;
    assignedResortId?: { _id: string; name: string } | null;
  }>;
  recentBookings: Array<{
    _id: string;
    bookingCode: string;
    status: string;
    checkIn: string;
    checkOut: string;
    pricingBreakdown: { totalAmount: number };
    resortId?: { _id: string; name: string };
    guestId?: { fullName: string; email: string };
    roomTypeId?: { name: string };
  }>;
  auditLogs: AuditLogItem[];
  globalAnalytics: {
    kpis: { totalRevenue: number; totalBookings: number; occupancyRate: number };
  };
  system: {
    dbStatus: string;
    connectionMode: 'atlas' | 'memory' | 'disconnected';
    databaseName: string | null;
    collections: Record<string, number>;
  };
}

export function AdminDashboard() {
  const routeLocation = useLocation();
  const section = getAdminSection(routeLocation.pathname);
  const tab = section === 'bookings' ? 'ledger' : section;
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<{ bookingId: string; message: string; error: boolean } | null>(null);
  const [userIdCopyFeedback, setUserIdCopyFeedback] = useState<{ userId: string; message: string; error: boolean } | null>(null);
  const [overviewError, setOverviewError] = useState('');
  const [resortSearch, setResortSearch] = useState('');
  const [userNameSort, setUserNameSort] = useState<'asc' | 'desc'>('asc');
  const [bookingStatusFilter, setBookingStatusFilter] = useState('all');
  const [bookingResortFilter, setBookingResortFilter] = useState('all');
  const [bookingFromDate, setBookingFromDate] = useState('');
  const [bookingToDate, setBookingToDate] = useState('');

  const [auditCopyFeedback, setAuditCopyFeedback] = useState<{
    eventId: string;
    message: string;
    error: boolean;
  } | null>(null);

  const [pendingResortStatus, setPendingResortStatus] = useState<{
    id: string;
    name: string;
    currentStatus: Resort['status'];
    requestedStatus: Resort['status'];
  } | null>(null);

  const [updatingResortStatus, setUpdatingResortStatus] = useState(false);

  const [resortStatusFeedback, setResortStatusFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [country, setCountry] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminOverviewResponse>('/admin/overview');
      setData(res);
      setOverviewError('');
    } catch (error) {
      setOverviewError(error instanceof Error ? error.message : 'Unable to load admin overview.');
      throw error;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview().catch(() => undefined);
  }, []);

  const handleRefresh = async () => {
    if (refreshing || loading) return;
    setRefreshing(true);
    try {
      await loadOverview();
    } catch {
      // loadOverview keeps the last successful data and exposes the error in the dashboard.
    } finally {
      setRefreshing(false);
    }
  };

  const handleCreateResort = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/admin/resorts', {
      method: 'POST',
      body: JSON.stringify({ name, location, country, tagline, description }),
    });
    setName('');
    setLocation('');
    setCountry('');
    setTagline('');
    setDescription('');
    await loadOverview();
  };

  const handleResortStatus = async () => {
    if (!pendingResortStatus || updatingResortStatus) return;

    setUpdatingResortStatus(true);
    setResortStatusFeedback(null);

    try {
      await apiRequest(`/admin/resorts/${pendingResortStatus.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: pendingResortStatus.requestedStatus }),
      });

      setResortStatusFeedback({
        type: 'success',
        message: `${pendingResortStatus.name} status updated to ${pendingResortStatus.requestedStatus}.`,
      });

      setPendingResortStatus(null);
      await loadOverview();
    } catch (error) {
      setResortStatusFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'Unable to update resort status.',
      });
    } finally {
      setUpdatingResortStatus(false);
    }
  };

  const handleRoleUpdate = async (
    userId: string,
    role: UserRole,
    assignedResortId: string | null
  ) => {
    await apiRequest(`/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role, assignedResortId }),
    });
    await loadOverview();
  };

  const handleCopyBookingReference = async (
    event: React.MouseEvent<HTMLButtonElement>,
    bookingId: string,
    bookingCode: string
  ) => {
    event.stopPropagation();
    try {
      await copyTextToClipboard(bookingCode);
      setCopyFeedback({ bookingId, message: 'Booking reference copied', error: false });
    } catch {
      setCopyFeedback({ bookingId, message: 'Could not copy booking reference', error: true });
    }
    window.setTimeout(() => setCopyFeedback(null), 2500);
  };

  const handleCopyUserId = async (
    event: React.MouseEvent<HTMLButtonElement>,
    userId: string
  ) => {
    event.stopPropagation();
    try {
      await copyTextToClipboard(userId);
      setUserIdCopyFeedback({ userId, message: 'User ID copied!', error: false });
    } catch {
      setUserIdCopyFeedback({ userId, message: 'Could not copy user ID', error: true });
    }
    window.setTimeout(() => setUserIdCopyFeedback(null), 2500);
  };

  const filteredResorts = data
    ? filterResortsByName(data.resorts, resortSearch)
    : [];

  const overviewStats = data ? getAdminOverviewStats(data) : null;
  const sortedUsers = data ? sortAdminUsers(data.users, userNameSort) : [];
  const filteredBookings = data
    ? filterAdminBookings(data.recentBookings, {
        status: bookingStatusFilter,
        resortId: bookingResortFilter,
        fromDate: bookingFromDate,
        toDate: bookingToDate,
      })
    : [];
  const sectionDetails: Record<string, { title: string; subtitle: string }> = {
    overview: { title: 'Platform overview', subtitle: 'A live snapshot of users, resort approvals, bookings, and platform activity.' },
    users: { title: 'User management', subtitle: 'Manage platform access, roles, and resort assignments.' },
    resorts: { title: 'Resort management', subtitle: 'Review resort profiles and manage property status.' },
    bookings: { title: 'Booking management', subtitle: 'Inspect recent bookings across the portfolio.' },
    audit: { title: 'Audit logs', subtitle: 'Review append-only platform governance events.' },
    monitoring: { title: 'System monitoring', subtitle: 'Inspect database connectivity and collection telemetry.' },
  };
  const currentSection = sectionDetails[section] || sectionDetails.overview;

  const handleCopyAuditEventId = async (
    event: React.MouseEvent<HTMLButtonElement>,
    eventId: string
  ) => {
    event.stopPropagation();

    try {
      await copyTextToClipboard(eventId);
      setAuditCopyFeedback({
        eventId,
        message: 'Event ID copied',
        error: false,
      });
    } catch {
      setAuditCopyFeedback({
        eventId,
        message: 'Could not copy event ID',
        error: true,
      });
    }

    window.setTimeout(() => setAuditCopyFeedback(null), 2500);
  };

  return (
    <AdminLayout>
    <DashboardShell
      badge="PLATFORM ADMIN"
      title={currentSection.title}
      subtitle={currentSection.subtitle}
      actions={
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading || refreshing}
            aria-label={refreshing ? 'Refreshing dashboard data' : 'Refresh dashboard data'}
            className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-4 py-1.5 text-xs font-semibold text-[#0F2926] transition-colors hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            {refreshing ? 'Refreshing…' : 'Refresh data'}
          </button>
          {data && (
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-xs font-semibold text-emerald-800">
              <Database className="h-3.5 w-3.5" />
              MongoDB ({data.system.connectionMode.toUpperCase()}): {data.system.dbStatus}
            </div>
          )}
          </div>
      }
    >
      {loading && !data ? (
        <div className="h-64 animate-pulse rounded-3xl bg-stone-200/70" />
      ) : overviewError && !data ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-white p-8 text-center">
          <p className="font-semibold text-red-800">Unable to load the platform dashboard.</p>
          <p className="mt-1 text-sm text-stone-600">{overviewError}</p>
          <button type="button" onClick={() => loadOverview().catch(() => undefined)} className="mt-4 rounded-full bg-[#0F2926] px-4 py-2 text-sm font-semibold text-white">
            Try again
          </button>
        </div>
      ) : (
        data && (
          <>
            {overviewError && (
              <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                Dashboard refresh failed: {overviewError}
              </div>
            )}
            {resortStatusFeedback && (
              <div
                role={resortStatusFeedback.type === 'error' ? 'alert' : 'status'}
                className={`mb-4 rounded-xl border px-4 py-3 text-sm ${
                  resortStatusFeedback.type === 'error'
                    ? 'border-red-200 bg-red-50 text-red-800'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                }`}
              >
                {resortStatusFeedback.message}
              </div>
            )}

            {tab === 'overview' && overviewStats && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <KpiCard label="Total users" value={overviewStats.totalUsers} subtitle="All registered platform accounts" icon={<Users className="h-5 w-5" />} accent="slate" />
                  <KpiCard label="Total organizers" value={overviewStats.totalOrganizers} subtitle="Resort manager accounts" icon={<ShieldCheck className="h-5 w-5" />} accent="gold" />
                  <KpiCard label="Total resorts" value={overviewStats.totalResorts} subtitle="Properties in the portfolio" icon={<Building2 className="h-5 w-5" />} />
                  <KpiCard label="Pending resort approvals" value={overviewStats.pendingApprovals} subtitle="Awaiting platform approval" icon={<Activity className="h-5 w-5" />} accent="rose" />
                  <KpiCard label="Approved resorts" value={overviewStats.approvedResorts} subtitle="Active properties" icon={<Check className="h-5 w-5" />} />
                  <KpiCard label="Total bookings" value={overviewStats.totalBookings} subtitle="All-time platform bookings" icon={<CalendarDays className="h-5 w-5" />} accent="slate" />
                </div>
                <section className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h2 className="font-serif-display text-lg font-bold text-[#0F2926]">Recent platform activity</h2>
                      <p className="mt-1 text-xs text-stone-500">Latest audit events from the platform</p>
                    </div>
                    <ScrollText className="h-5 w-5 text-[#9E7840]" />
                  </div>
                  {data.auditLogs.length === 0 ? (
                    <p className="mt-5 rounded-xl bg-[#FAF8F5] px-4 py-6 text-center text-sm text-stone-500">No platform activity has been recorded yet.</p>
                  ) : (
                    <div className="mt-4 divide-y divide-stone-100">
                      {data.auditLogs.slice(0, 6).map((log) => (
                        <div key={log._id} className="flex flex-col justify-between gap-1 py-3 sm:flex-row sm:items-center">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#0F2926]">{log.action}</p>
                            <p className="truncate text-xs text-stone-600">{log.details}</p>
                          </div>
                          <span className="shrink-0 text-[11px] text-stone-400">{new Date(log.createdAt).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {tab === 'resorts' && (
              <div className="mt-6 grid gap-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-7">
                  <input
                    type="search"
                    value={resortSearch}
                    onChange={(event) => setResortSearch(event.target.value)}
                    placeholder="Search resorts by name"
                    aria-label="Search resorts by name"
                    className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm"
                  />

                  {filteredResorts.length === 0 ? (
                    <p className="rounded-2xl border border-stone-200 bg-white px-5 py-8 text-center text-sm text-stone-500">
                      No resorts match “{resortSearch}”.
                    </p>
                  ) : (
                    filteredResorts.map((r) => (
                      <div
                        key={r._id}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-xs"
                      >
                        <div className="flex items-center gap-4">
                          <img
                            src={r.heroImage}
                            alt={r.name}
                            className="h-16 w-20 rounded-2xl object-cover"
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-serif-display text-lg font-bold text-[#0F2926]">
                                {r.name}
                              </h3>
                              <StatusBadge status={r.status} />
                            </div>
                            <p className="text-xs text-stone-500">
                              {r.location}, {r.country}
                            </p>
                          </div>
                        </div>

                        <select
                          value={r.status}
                          onChange={(e) => {
                            const requestedStatus = e.target.value as Resort['status'];
                            if (requestedStatus !== r.status) {
                              setResortStatusFeedback(null);
                              setPendingResortStatus({
                                id: r._id,
                                name: r.name,
                                currentStatus: r.status,
                                requestedStatus,
                              });
                            }
                          }}
                          className="rounded-full border border-stone-300 bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#0F2926]"
                        >
                          <option value="active">Active</option>
                          <option value="maintenance">Maintenance</option>
                          <option value="archived">Archived</option>
                        </select>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs lg:col-span-5">
                  <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
                    Onboard New Resort Property
                  </h2>
                  <form onSubmit={handleCreateResort} className="mt-4 space-y-3">
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Resort Name"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                    />
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="text"
                        required
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="City / Region"
                        className="rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                      />
                      <input
                        type="text"
                        required
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        placeholder="Country"
                        className="rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                      />
                    </div>
                    <input
                      type="text"
                      value={tagline}
                      onChange={(e) => setTagline(e.target.value)}
                      placeholder="Editorial tagline"
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                    />
                    <textarea
                      required
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Property description..."
                      className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#0F2926] py-2.5 text-sm font-semibold text-white hover:bg-[#173D38] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      Launch Resort
                    </button>
                  </form>
                </div>
              </div>
            )}

            {tab === 'users' && (
              <div className="mt-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3">
                  <label htmlFor="admin-user-name-sort" className="text-sm font-semibold text-[#0F2926]">Sort users by name</label>
                  <select
                    id="admin-user-name-sort"
                    aria-label="Sort users by name"
                    value={userNameSort}
                    onChange={(event) => setUserNameSort(event.target.value as 'asc' | 'desc')}
                    className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="asc">Name A–Z</option>
                    <option value="desc">Name Z–A</option>
                  </select>
                  <span className="text-xs text-stone-500" aria-live="polite">Current order: {userNameSort === 'asc' ? 'A–Z' : 'Z–A'}</span>
                </div>
                <div className="overflow-x-auto rounded-3xl border border-stone-200 bg-white shadow-xs">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-stone-200 bg-[#FAF8F5] text-xs uppercase tracking-wider text-stone-500">
                    <tr>
                      <th className="px-5 py-3.5">User</th>
                      <th className="px-5 py-3.5">Email</th>
                      <th className="px-5 py-3.5">Role</th>
                      <th className="px-5 py-3.5">Account Status</th>
                      <th className="px-5 py-3.5">Assigned Resort</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {sortedUsers.map((u) => (
                      <tr key={u._id}>
                        <td className="px-5 py-3.5 font-semibold text-[#0F2926]">
                          <div>{u.fullName}</div>
                          <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] font-normal text-stone-500">
                            <span className="font-mono">{u._id}</span>
                            <button
                              type="button"
                              aria-label={`Copy user ID ${u._id}`}
                              title="Copy user ID"
                              onClick={(event) => handleCopyUserId(event, u._id)}
                              className="rounded p-1 text-stone-500 transition-colors hover:bg-stone-100 hover:text-[#0F2926]"
                            >
                              {userIdCopyFeedback?.userId === u._id && !userIdCopyFeedback.error ? (
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                            {userIdCopyFeedback?.userId === u._id && (
                              <span
                                role={userIdCopyFeedback.error ? 'alert' : 'status'}
                                className={userIdCopyFeedback.error ? 'text-red-700' : 'text-emerald-700'}
                              >
                                {userIdCopyFeedback.message}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-stone-600">{u.email}</td>
                        <td className="px-5 py-3.5">
                          <select
                            value={u.role}
                            onChange={(e) =>
                              handleRoleUpdate(
                                u._id,
                                e.target.value as UserRole,
                                u.assignedResortId?._id || null
                              )
                            }
                            className="rounded-lg border border-stone-300 bg-[#FAF8F5] px-2.5 py-1 text-xs font-semibold capitalize"
                          >
                            <option value="guest">guest</option>
                            <option value="staff">staff</option>
                            <option value="manager">manager</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                        <td className="px-5 py-3.5">
                          <StatusBadge status={getAdminUserStatus(u.isActive)} />
                        </td>
                        <td className="px-5 py-3.5">
                          <select
                            value={u.assignedResortId?._id || ''}
                            onChange={(e) =>
                              handleRoleUpdate(u._id, u.role, e.target.value || null)
                            }
                            className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs"
                          >
                            <option value="">All / Portfolio</option>
                            {data.resorts.map((r) => (
                              <option key={r._id} value={r._id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            )}

            {tab === 'ledger' && (
              <div className="mt-6 space-y-4">
                <div className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-[minmax(11rem,1fr)_minmax(11rem,1fr)_minmax(10rem,1fr)_minmax(10rem,1fr)_auto]">
                  <label className="space-y-1 text-xs font-semibold text-stone-600">
                    Booking status
                    <select
                      aria-label="Filter bookings by status"
                      value={bookingStatusFilter}
                      onChange={(event) => setBookingStatusFilter(event.target.value)}
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-normal text-stone-800"
                    >
                      <option value="all">All statuses</option>
                      {adminBookingStatuses.map((status) => (
                        <option key={status} value={status}>{status.replace('_', ' ')}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-stone-600">
                    Resort
                    <select
                      aria-label="Filter bookings by resort"
                      value={bookingResortFilter}
                      onChange={(event) => setBookingResortFilter(event.target.value)}
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-normal text-stone-800"
                    >
                      <option value="all">All resorts</option>
                      {data.resorts.map((resort) => (
                        <option key={resort._id} value={resort._id}>{resort.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-stone-600">
                    Check-in from
                    <input
                      type="date"
                      aria-label="Filter bookings from check-in date"
                      value={bookingFromDate}
                      onChange={(event) => setBookingFromDate(event.target.value)}
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-normal text-stone-800"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-stone-600">
                    Check-in to
                    <input
                      type="date"
                      aria-label="Filter bookings to check-in date"
                      value={bookingToDate}
                      onChange={(event) => setBookingToDate(event.target.value)}
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-normal text-stone-800"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={bookingStatusFilter === 'all' && bookingResortFilter === 'all' && !bookingFromDate && !bookingToDate}
                    onClick={() => {
                      setBookingStatusFilter('all');
                      setBookingResortFilter('all');
                      setBookingFromDate('');
                      setBookingToDate('');
                    }}
                    className="self-end rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >Clear filters</button>
                </div>
                <p className="text-sm text-stone-600" role="status">
                  {filteredBookings.length} matching {filteredBookings.length === 1 ? 'booking' : 'bookings'}
                </p>
                <div className="overflow-x-auto rounded-3xl border border-stone-200 bg-white shadow-xs">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-stone-200 bg-[#FAF8F5] text-xs uppercase tracking-wider text-stone-500">
                    <tr>
                      <th className="px-5 py-3.5">Code</th>
                      <th className="px-5 py-3.5">Resort</th>
                      <th className="px-5 py-3.5">Guest</th>
                      <th className="px-5 py-3.5">Dates</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredBookings.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-12 text-center text-sm text-stone-500">
                          No bookings match these filters.
                        </td>
                      </tr>
                    ) : filteredBookings.map((b) => (
                      <tr key={b._id}>
                        <td className="px-5 py-3.5 font-mono text-xs font-bold text-[#9E7840]">
                          <span className="inline-flex items-center gap-1.5">
                            {b.bookingCode}
                            <button
                              type="button"
                              aria-label={`Copy booking reference ${b.bookingCode}`}
                              title="Copy booking reference"
                              onClick={(event) => handleCopyBookingReference(event, b._id, b.bookingCode)}
                              className="rounded p-1 text-stone-500 transition-colors hover:bg-stone-100 hover:text-[#0F2926]"
                            >
                              {copyFeedback?.bookingId === b._id && !copyFeedback.error ? (
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                            {copyFeedback?.bookingId === b._id && (
                              <span
                                role={copyFeedback.error ? 'alert' : 'status'}
                                className={`font-sans text-[11px] font-medium ${copyFeedback.error ? 'text-red-700' : 'text-emerald-700'}`}
                              >
                                {copyFeedback.message}
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs font-semibold text-[#0F2926]">
                          {b.resortId?.name}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-stone-600">
                          {b.guestId?.fullName} ({b.guestId?.email})
                        </td>
                        <td className="px-5 py-3.5 text-xs text-stone-500">
                          {formatDateShort(b.checkIn)} → {formatDateShort(b.checkOut)}
                        </td>
                        <td className="px-5 py-3.5">
                          <StatusBadge status={b.status} />
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold text-[#0F2926]">
                          {formatCurrencyExact(b.pricingBreakdown.totalAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            )}

            {(tab === 'audit' || tab === 'monitoring') && (
              <div className="mt-6 space-y-6">
                {tab === 'monitoring' && (
                <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
                  <div className="flex items-center gap-2 text-[#0F2926]">
                    <Activity className="h-5 w-5 text-emerald-700" />
                    <h2 className="font-serif-display text-lg font-bold">
                      MongoDB Collection Telemetry
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-stone-500">
                    Database: {data.system.databaseName || 'ephemeral-demo'}
                  </p>
                  <div className="mt-4 space-y-2">
                    {Object.entries(data.system.collections).map(([col, count]) => (
                      <div
                        key={col}
                        className="flex items-center justify-between rounded-xl bg-[#FAF8F5] px-3.5 py-2 text-xs"
                      >
                        <span className="font-mono font-semibold text-stone-700">{col}</span>
                        <span className="font-bold text-[#0F2926]">{count} docs</span>
                      </div>
                    ))}
                  </div>
                </div>
                )}

                {tab === 'audit' && (
                <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
                  <h2 className="font-serif-display text-lg font-bold text-[#0F2926]">
                    Recent System Audit Trail
                  </h2>
                  <div className="mt-4 space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {data.auditLogs.length === 0 && (
                      <p className="rounded-xl bg-[#FAF8F5] px-4 py-8 text-center text-sm text-stone-500">
                        No audit events have been recorded yet.
                      </p>
                    )}
                    {data.auditLogs.map((log) => (
                      <div
                        key={log._id}
                        className="rounded-2xl border border-stone-100 bg-[#FAF8F5] px-4 py-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#0F2926]">{log.action}</span>
                          <span className="text-stone-400">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="mt-1 text-stone-700">{log.details}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                          <span className="font-mono">Event ID: {log._id}</span>
                          <button
                            type="button"
                            aria-label={`Copy audit event ID ${log._id}`}
                            title="Copy event ID"
                            onClick={(event) => handleCopyAuditEventId(event, log._id)}
                            className="rounded p-1 text-stone-500 transition-colors hover:bg-stone-200 hover:text-[#0F2926]"
                          >
                            {auditCopyFeedback?.eventId === log._id && !auditCopyFeedback.error ? (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                          {auditCopyFeedback?.eventId === log._id && (
                            <span
                              role={auditCopyFeedback.error ? 'alert' : 'status'}
                              className={auditCopyFeedback.error ? 'text-red-700' : 'text-emerald-700'}
                            >
                              {auditCopyFeedback.message}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-stone-500">
                          Actor: {log.actorEmail} ({log.actorRole})
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
                )}
              </div>
            )}

            {pendingResortStatus && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
                <section
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="resort-status-dialog-title"
                  className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
                >
                  <h2
                    id="resort-status-dialog-title"
                    className="font-serif-display text-xl font-bold text-[#0F2926]"
                  >
                    Confirm resort status change
                  </h2>
                  <p className="mt-3 text-sm text-stone-700">
                    Change <strong>{pendingResortStatus.name}</strong> from{' '}
                    <strong className="capitalize">{pendingResortStatus.currentStatus}</strong> to{' '}
                    <strong className="capitalize">{pendingResortStatus.requestedStatus}</strong>?
                  </p>
                  <div className="mt-6 flex justify-end gap-3">
                    <button
                      type="button"
                      disabled={updatingResortStatus}
                      onClick={() => setPendingResortStatus(null)}
                      className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={updatingResortStatus}
                      onClick={handleResortStatus}
                      className="rounded-full bg-[#0F2926] px-4 py-2 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60"
                    >
                      {updatingResortStatus ? 'Updating…' : 'Confirm'}
                    </button>
                  </div>
                </section>
              </div>
            )}
          </>
        )
      )}
    </DashboardShell>
    </AdminLayout>
  );
}

