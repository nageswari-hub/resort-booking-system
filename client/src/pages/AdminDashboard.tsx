
import { useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  Check,
  Copy,
  Database,
  DollarSign,
  Plus,
  ScrollText,
  Users,
} from 'lucide-react';
import { DashboardShell } from '../components/DashboardShell';
import { KpiCard } from '../components/KpiCard';
import { StatusBadge } from '../components/StatusBadge';
import { apiRequest } from '../lib/api';
import { filterResortsByName } from '../lib/resortSearch.js';
import { copyTextToClipboard } from '../lib/clipboard.js';
import { formatCurrencyExact, formatDateShort } from '../lib/format';
import { AuditLogItem, Resort, UserRole } from '../types';

interface AdminOverviewResponse {
  resorts: Resort[];
  users: Array<{
    _id: string;
    fullName: string;
    email: string;
    role: UserRole;
    isActive: boolean;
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

export function AdminDashboard() {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [tab, setTab] = useState<'resorts' | 'users' | 'ledger' | 'audit'>('resorts');
  const [loading, setLoading] = useState(true);
  const [resortSearch, setResortSearch] = useState('');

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
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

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

  const filteredResorts = data
    ? filterResortsByName(data.resorts, resortSearch)
    : [];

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
    <DashboardShell
      badge="Dashboard 4 • Platform Super-Admin"
      title="Global Resort Governance & Atlas Telemetry"
      subtitle="Onboard properties, manage RBAC staff assignments, inspect global revenue ledgers, and audit activity."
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
      ) : (
        data && (
          <>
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

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard
                label="Portfolio Properties"
                value={data.resorts.length}
                subtitle={`${data.system.collections.rooms || 0} total room units`}
                icon={<Building2 className="h-5 w-5" />}
              />
              <KpiCard
                label="Platform Gross Volume"
                value={formatCurrencyExact(data.globalAnalytics.kpis.totalRevenue)}
                subtitle={`${data.globalAnalytics.kpis.totalBookings} total bookings`}
                icon={<DollarSign className="h-5 w-5" />}
                accent="gold"
              />
              <KpiCard
                label="Registered Accounts"
                value={data.users.length}
                subtitle="Across 4 RBAC permission tiers"
                icon={<Users className="h-5 w-5" />}
                accent="slate"
              />
              <KpiCard
                label="Audit Events Logged"
                value={data.auditLogs.length}
                subtitle="Immutable security & ops trail"
                icon={<ScrollText className="h-5 w-5" />}
                accent="rose"
              />
            </div>

            <div className="mt-8 flex flex-wrap gap-2">
              {[
                { id: 'resorts', label: `Resorts (${data.resorts.length})` },
                { id: 'users', label: `Users & RBAC (${data.users.length})` },
                { id: 'ledger', label: `Global Ledger (${data.recentBookings.length})` },
                { id: 'audit', label: 'Audit Logs & DB Health' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id as typeof tab)}
                  className={`rounded-full px-5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    tab === t.id
                      ? 'bg-[#0F2926] text-white'
                      : 'border border-stone-300 bg-white text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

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
              <div className="mt-6 overflow-x-auto rounded-3xl border border-stone-200 bg-white shadow-xs">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-stone-200 bg-[#FAF8F5] text-xs uppercase tracking-wider text-stone-500">
                    <tr>
                      <th className="px-5 py-3.5">User</th>
                      <th className="px-5 py-3.5">Email</th>
                      <th className="px-5 py-3.5">Role</th>
                      <th className="px-5 py-3.5">Assigned Resort</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {data.users.map((u) => (
                      <tr key={u._id}>
                        <td className="px-5 py-3.5 font-semibold text-[#0F2926]">{u.fullName}</td>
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
                          {b.bookingCode}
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

            {tab === 'audit' && (
              <div className="mt-6 grid gap-6 lg:grid-cols-12">
                <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs lg:col-span-4">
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

                <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-xs lg:col-span-8">
                  <h2 className="font-serif-display text-lg font-bold text-[#0F2926]">
                    Recent System Audit Trail
                  </h2>
                  <div className="mt-4 space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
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
  );
}
  