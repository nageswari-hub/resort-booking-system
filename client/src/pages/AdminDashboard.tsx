Resolved `AdminDashboard.tsx` (`feat/admin-resort-search-placeholder` + `main` combined: kept `Search resorts by name...` placeholder alongside `main`'s full search, Escape clear, `X` button, status filter, sort, and result count; replace entire file):

```tsx
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Activity,
  Building2,
  CalendarDays,
  Check,
  Copy,
  Database,
  Download,
  MapPin,
  ScrollText,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { AdminLayout } from '../components/AdminLayout';
import { AdminResortOnboarding } from '../components/AdminResortOnboarding';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../lib/api';
import {
  filterResortsByName,
  getResortSearchResultLabel,
  shouldClearResortSearchOnEscape,
} from '../lib/resortSearch.js';
import { filterResortsByStatus, type AdminResortStatusFilter } from '../lib/adminResortFilters.js';
import { shouldFocusResortSearch } from '../lib/resortSearchShortcut.js';
import { formatResortLocation } from '../lib/resortLocationLabel.js';
import { sortResortsByName, type ResortNameSortDirection } from '../lib/adminResortSort.js';
import { getAdminResortStatusSummary } from '../lib/adminResortStatusSummary.js';
import { getResortProfileCompleteness } from '../lib/resortProfileCompleteness.js';
import { copyTextToClipboard } from '../lib/clipboard.js';
import { getAdminOverviewStats, getAdminSection } from '../lib/adminOverview.js';
import { formatAccountCreatedAt } from '../lib/accountCreatedAt.js';
import { adminUserRoles, buildAdminUserQuery, sortAdminUsers } from '../lib/adminUserFilters.js';
import { getAdminUserStatus } from '../lib/adminUserStatus.js';
import { getAdminUserResultCountLabel } from '../lib/adminUserResultCount.js';
import { buildAdminUsersCsv } from '../lib/adminUsersCsv.js';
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
    createdAt?: string | null;
    assignedResortId?: { _id: string; name: string } | null;
  }>;
  recentBookings: Array<{
    _id: string;
    bookingCode: string;
    status: string;
    checkIn: string;
    checkOut: string;
    pricingBreakdown: { totalAmount: number };
    resortId?: { name: string };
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

interface AdminUsersResponse {
  users: AdminOverviewResponse['users'];
  pagination: { page: number; pageSize: number; totalUsers: number; totalPages: number };
}

export function AdminDashboard() {
  const routeLocation = useLocation();
  const section = getAdminSection(routeLocation.pathname);
  const tab = section === 'bookings' ? 'ledger' : section;
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [copyFeedback, setCopyFeedback] = useState<{ bookingId: string; message: string; error: boolean } | null>(null);
  const [resortNameCopyFeedback, setResortNameCopyFeedback] = useState<{ resortId: string; message: string; error: boolean } | null>(null);
  const [userEmailCopyFeedback, setUserEmailCopyFeedback] = useState<{ userId: string; message: string; error: boolean } | null>(null);
  const [userIdCopyFeedback, setUserIdCopyFeedback] = useState<{ userId: string; message: string; error: boolean } | null>(null);
  const [overviewError, setOverviewError] = useState('');
  const [resortSearch, setResortSearch] = useState('');
  const [resortStatusFilter, setResortStatusFilter] = useState<AdminResortStatusFilter>('all');
  const resortSearchInputRef = useRef<HTMLInputElement>(null);
  const [resortNameSort, setResortNameSort] = useState<ResortNameSortDirection>('asc');
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<UserRole | 'all'>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [userPage, setUserPage] = useState(1);
  const [userPageData, setUserPageData] = useState<AdminUsersResponse | null>(null);
  const [userPageLoading, setUserPageLoading] = useState(false);
  const [userPageError, setUserPageError] = useState('');
  const [userPageRetry, setUserPageRetry] = useState(0);
  const [userNameSort, setUserNameSort] = useState<'asc' | 'desc'>('asc');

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

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!resortSearchInputRef.current) return;
      const dialogOpen = document.querySelector('[role="dialog"], [aria-modal="true"], dialog[open]') !== null;
      if (!shouldFocusResortSearch(event, dialogOpen)) return;
      event.preventDefault();
      resortSearchInputRef.current.focus();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (section !== 'users') return;
    let cancelled = false;
    const query = buildAdminUserQuery({
      page: userPage,
      pageSize: 10,
      search: userSearch,
      role: userRoleFilter,
      status: userStatusFilter,
    });
    setUserPageLoading(true);
    setUserPageError('');
    apiRequest<AdminUsersResponse>(`/admin/users?${query}`)
      .then((response) => {
        if (!cancelled) setUserPageData(response);
      })
      .catch((error) => {
        if (!cancelled) {
          setUserPageData(null);
          setUserPageError(error instanceof Error ? error.message : 'Unable to load users.');
        }
      })
      .finally(() => {
        if (!cancelled) setUserPageLoading(false);
      });
    return () => { cancelled = true; };
  }, [section, userPage, userSearch, userRoleFilter, userStatusFilter, userPageRetry]);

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
    setUserPageRetry((retry) => retry + 1);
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

  const handleCopyResortName = async (
    event: React.MouseEvent<HTMLButtonElement>,
    resortId: string,
    resortName: string
  ) => {
    event.stopPropagation();
    try {
      await copyTextToClipboard(resortName);
      setResortNameCopyFeedback({ resortId, message: 'Copied', error: false });
    } catch {
      setResortNameCopyFeedback({ resortId, message: 'Could not copy resort name', error: true });
    }
    window.setTimeout(() => setResortNameCopyFeedback(null), 2500);
  };

  const handleCopyUserEmail = async (
    event: React.MouseEvent<HTMLButtonElement>,
    userId: string,
    email: string
  ) => {
    event.stopPropagation();
    try {
      await copyTextToClipboard(email);
      setUserEmailCopyFeedback({ userId, message: 'Copied!', error: false });
    } catch {
      setUserEmailCopyFeedback({ userId, message: 'Could not copy email', error: true });
    }
    window.setTimeout(() => setUserEmailCopyFeedback(null), 2500);
  };

  const handleExportUsersCsv = () => {
    const csv = buildAdminUsersCsv(sortedUsers);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const downloadUrl = URL.createObjectURL(blob);
    const downloadLink = document.createElement('a');
    downloadLink.href = downloadUrl;
    downloadLink.download = 'admin-users.csv';
    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);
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
    ? sortResortsByName(
        filterResortsByStatus(
          filterResortsByName(data.resorts, resortSearch),
          resortStatusFilter
        ),
        resortNameSort
      )
    : [];
  const resortStatusSummary = getAdminResortStatusSummary(data?.resorts ?? []);

  const overviewStats = data ? getAdminOverviewStats(data) : null;
  const users = userPageData?.users || [];
  const sortedUsers = sortAdminUsers(users, userNameSort);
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
        data && (
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-xs font-semibold text-emerald-800">
            <Database className="h-3.5 w-3.5" />
            MongoDB ({data.system.connectionMode.toUpperCase()}): {data.system.dbStatus}
          </div>
        )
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
                  <div className="grid grid-cols-3 gap-2 rounded-2xl border border-stone-200 bg-white p-3 shadow-xs sm:gap-4 sm:p-4" aria-label="Resort status summary">
                    <div className="text-center">
                      <p className="text-lg font-bold text-[#0F2926]">{resortStatusSummary.total}</p>
                      <p className="text-[11px] text-stone-500 sm:text-xs">Total</p>
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-bold text-emerald-700">{resortStatusSummary.active}</p>
                      <p className="text-[11px] text-stone-500 sm:text-xs">Active</p>
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-bold text-stone-600">{resortStatusSummary.inactive}</p>
                      <p className="text-[11px] text-stone-500 sm:text-xs">Inactive</p>
                    </div>
                  </div>
                  <div>
                    <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
                      <div className="relative">
                        <input
                          ref={resortSearchInputRef}
                          type="search"
                          value={resortSearch}
                          maxLength={100}
                          onChange={(event) => setResortSearch(event.target.value)}
                          onKeyDown={(event) => {
                            if (shouldClearResortSearchOnEscape(event.key, resortSearch)) {
                              event.preventDefault();
                              setResortSearch('');
                            }
                          }}
                          placeholder="Search resorts by name..."
                          aria-label="Search resorts by name"
                          className={`w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm ${resortSearch.trim() ? 'pr-10' : ''}`}
                        />
                        {resortSearch.trim() && (
                          <button
                            type="button"
                            onClick={() => setResortSearch('')}
                            aria-label="Clear resort search"
                            title="Clear search"
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-800"
                          >
                            <X aria-hidden="true" className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      <select
                        value={resortStatusFilter}
                        onChange={(event) => setResortStatusFilter(event.target.value as AdminResortStatusFilter)}
                        aria-label="Filter resorts by status"
                        className="rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm"
                      >
                        <option value="all">All statuses</option>
                        <option value="active">Active</option>
                        <option value="inactive">Inactive</option>
                        <option value="maintenance">Maintenance</option>
                      </select>
                      <select
                        value={resortNameSort}
                        onChange={(event) => setResortNameSort(event.target.value as ResortNameSortDirection)}
                        aria-label="Sort resorts by name"
                        className="rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm"
                      >
                        <option value="asc">Name: A–Z</option>
                        <option value="desc">Name: Z–A</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setResortStatusFilter('all')}
                        disabled={resortStatusFilter === 'all'}
                        className="rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-medium text-stone-700 enabled:hover:bg-stone-50 disabled:cursor-default disabled:opacity-50"
                      >
                        Clear filter
                      </button>
                    </div>
                    <p role="status" aria-live="polite" className="mt-1.5 text-xs text-stone-500">
                      {getResortSearchResultLabel(filteredResorts.length)}
                    </p>
                  </div>

                  {filteredResorts.length === 0 ? (
                    <p className="rounded-2xl border border-stone-200 bg-white px-5 py-8 text-center text-sm text-stone-500">
                      No resorts match the current search and status filters.
                    </p>
                  ) : (
                    filteredResorts.map((r) => {
                      const completeness = getResortProfileCompleteness(r);
                      const completenessStyles = completeness.status === 'complete'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : completeness.status === 'partial'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-rose-200 bg-rose-50 text-rose-800';
                      return (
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
                              <button
                                type="button"
                                aria-label={`Copy resort name ${r.name}`}
                                title="Copy resort name"
                                onClick={(event) => handleCopyResortName(event, r._id, r.name)}
                                className="rounded-full p-1.5 text-stone-500 hover:bg-stone-100 hover:text-[#0F2926]"
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              {resortNameCopyFeedback?.resortId === r._id && (
                                <span
                                  role={resortNameCopyFeedback.error ? 'alert' : 'status'}
                                  className={resortNameCopyFeedback.error ? 'text-xs text-red-700' : 'text-xs text-emerald-700'}
                                >
                                  {resortNameCopyFeedback.message}
                                </span>
                              )}
                              <StatusBadge status={r.status} />
                              <span
                                role="status"
                                aria-label={`Profile ${completeness.percentage}% complete`}
                                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${completenessStyles}`}
                              >
                                {completeness.percentage}% Complete
                              </span>
                            </div>
                            <p className="inline-flex items-center gap-1 text-xs text-stone-500">
                              <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                              {formatResortLocation(r.location, r.country)}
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
                      );
                    })
                  )}
                </div>

                <AdminResortOnboarding
                  managers={data.users}
                  onPublished={async () => { await loadOverview(); }}
                />
              </div>
            )}

            {tab === 'users' && (
              <div className="mt-6 space-y-4">
                <div className="grid gap-3 rounded-2xl border border-stone-200 bg-white p-4 sm:grid-cols-2 xl:grid-cols-[minmax(16rem,1fr)_12rem_12rem_12rem_auto_auto]">
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(event) => {
                      setUserSearch(event.target.value);
                      setUserPage(1);
                    }}
                    placeholder="Search name or email"
                    aria-label="Search users by name or email"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                  />
                  <select
                    aria-label="Filter users by role"
                    value={userRoleFilter}
                    onChange={(event) => {
                      setUserRoleFilter(event.target.value as UserRole | 'all');
                      setUserPage(1);
                    }}
                    className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="all">All roles</option>
                    {adminUserRoles.map((role) => (
                      <option key={role} value={role}>{role}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter users by account status"
                    value={userStatusFilter}
                    onChange={(event) => {
                      setUserStatusFilter(event.target.value as typeof userStatusFilter);
                      setUserPage(1);
                    }}
                    className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="all">All statuses</option>
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                  <select
                    aria-label="Sort users by name"
                    value={userNameSort}
                    onChange={(event) => setUserNameSort(event.target.value as 'asc' | 'desc')}
                    className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="asc">Name A–Z</option>
                    <option value="desc">Name Z–A</option>
                  </select>
                  <button
                    type="button"
                    disabled={!userSearch && userRoleFilter === 'all' && userStatusFilter === 'all'}
                    onClick={() => {
                      setUserSearch('');
                      setUserRoleFilter('all');
                      setUserStatusFilter('all');
                      setUserPage(1);
                    }}
                    className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Clear filters
                  </button>
                  <button
                    type="button"
                    onClick={handleExportUsersCsv}
                    disabled={userPageLoading || users.length === 0}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#0F2926] bg-[#0F2926] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173D38] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Export CSV
                  </button>
                </div>

                {userPageData && !userPageLoading && !userPageError && (
                  <p role="status" className="text-sm text-stone-600">
                    {getAdminUserResultCountLabel(userPageData.pagination.totalUsers)}
                  </p>
                )}

                <div className="overflow-x-auto rounded-3xl border border-stone-200 bg-white shadow-xs">
                  {userPageLoading ? (
                    <p role="status" className="px-5 py-12 text-center text-sm text-stone-500">Loading users…</p>
                  ) : userPageError ? (
                    <div role="alert" className="px-5 py-10 text-center text-sm text-red-800">
                      <p>{userPageError}</p>
                      <button
                        type="button"
                        onClick={() => setUserPageRetry((retry) => retry + 1)}
                        className="mt-3 rounded-lg border border-stone-300 px-3 py-1.5 font-semibold"
                      >
                        Try again
                      </button>
                    </div>
                  ) : users.length === 0 ? (
                    <p role="status" className="px-5 py-12 text-center text-sm text-stone-500">
                      {userPageData?.pagination.totalUsers === 0 && !userSearch.trim() && userRoleFilter === 'all' && userStatusFilter === 'all'
                        ? 'No user accounts are available.'
                        : 'No users match these filters. Try adjusting or clearing them.'}
                    </p>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-stone-200 bg-[#FAF8F5] text-xs uppercase tracking-wider text-stone-500">
                        <tr>
                          <th className="px-5 py-3.5">User</th>
                          <th className="px-5 py-3.5">Email</th>
                          <th className="px-5 py-3.5">Role</th>
                          <th className="px-5 py-3.5">Account Status</th>
                          <th className="whitespace-nowrap px-5 py-3.5">Joined</th>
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
                            <td className="px-5 py-3.5 text-xs text-stone-600">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span>{u.email}</span>
                                <button
                                  type="button"
                                  aria-label={`Copy email ${u.email}`}
                                  title="Copy email"
                                  onClick={(event) => handleCopyUserEmail(event, u._id, u.email)}
                                  className="rounded p-1 text-stone-500 transition-colors hover:bg-stone-100 hover:text-[#0F2926]"
                                >
                                  {userEmailCopyFeedback?.userId === u._id && !userEmailCopyFeedback.error ? (
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                </button>
                                {userEmailCopyFeedback?.userId === u._id && (
                                  <span
                                    role={userEmailCopyFeedback.error ? 'alert' : 'status'}
                                    className={userEmailCopyFeedback.error ? 'text-red-700' : 'text-emerald-700'}
                                  >
                                    {userEmailCopyFeedback.message}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-5 py-3.5">
                              <select
                                value={u.role}
                                onChange={(event) =>
                                  handleRoleUpdate(
                                    u._id,
                                    event.target.value as UserRole,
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
                            <td className="whitespace-nowrap px-5 py-3.5 text-xs text-stone-600">
                              {formatAccountCreatedAt(u.createdAt)}
                            </td>
                            <td className="px-5 py-3.5">
                              <select
                                value={u.assignedResortId?._id || ''}
                                onChange={(event) =>
                                  handleRoleUpdate(u._id, u.role, event.target.value || null)
                                }
                                className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs"
                              >
                                <option value="">All / Portfolio</option>
                                {data.resorts.map((resort) => (
                                  <option key={resort._id} value={resort._id}>{resort.name}</option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                {userPageData && userPageData.pagination.totalPages > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setUserPage((page) => Math.max(1, page - 1))}
                      disabled={userPage <= 1 || userPageLoading}
                      className="rounded-lg border border-stone-300 px-3 py-2 text-sm font-semibold text-stone-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <span className="text-sm text-stone-600">
                      Page {userPageData.pagination.page} of {userPageData.pagination.totalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setUserPage((page) => page + 1)}
                      disabled={userPage >= userPageData.pagination.totalPages || userPageLoading}
                      className="rounded-lg border border-stone-300 px-3 py-2 text-sm font-semibold text-stone-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            )}

            {tab === 'ledger' && (
              <div className="mt-6 overflow-x-auto rounded-3xl border border-stone-200 bg-white shadow-xs">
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
                    {data.recentBookings.map((b) => (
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
```