import { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface NotificationItem {
  _id: string;
  category: 'occupancy' | 'inventory' | 'maintenance' | 'roster';
  priority: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  targetSectionId?: string;
  read: boolean;
  createdAt: string;
}

interface NotificationsResponse {
  unreadCount: number;
  notifications: NotificationItem[];
}

export function ManagerNotificationCenter({ resortId }: { resortId?: string }) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (resortId) params.set('resortId', resortId);
      if (categoryFilter) params.set('category', categoryFilter);
      if (priorityFilter) params.set('priority', priorityFilter);
      if (readFilter !== 'all') params.set('read', readFilter === 'read' ? 'true' : 'false');
      const res = await apiRequest<NotificationsResponse>(
        `/manager/notifications?${params.toString()}`
      );
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [resortId, categoryFilter, priorityFilter, readFilter]);

  const markRead = async (id: string) => {
    try {
      await apiRequest(`/manager/notifications/${id}/read`, { method: 'PATCH' });
      await loadNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark notification read.');
    }
  };

  const markAllRead = async () => {
    try {
      await apiRequest('/manager/notifications/read-all', { method: 'PATCH' });
      await loadNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark all notifications read.');
    }
  };

  const grouped = notifications.reduce<Record<string, NotificationItem[]>>((acc, n) => {
    const dateKey = n.createdAt.slice(0, 10);
    acc[dateKey] = acc[dateKey] ?? [];
    acc[dateKey].push(n);
    return acc;
  }, {});

  return (
    <div id="notification-center" className="mt-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-[#9E7840]" />
          <h2 className="font-serif-display text-xl font-bold text-[#0F2926]">
            Manager Notification Center
          </h2>
          {unreadCount > 0 && (
            <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
              {unreadCount} unread
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">All Categories</option>
            <option value="occupancy">Occupancy</option>
            <option value="inventory">Inventory</option>
            <option value="maintenance">Maintenance</option>
            <option value="roster">Roster</option>
          </select>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="">All Priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select
            value={readFilter}
            onChange={(e) => setReadFilter(e.target.value as 'all' | 'unread' | 'read')}
            className="rounded-xl border border-stone-300 px-2.5 py-1.5 text-xs"
          >
            <option value="all">All</option>
            <option value="unread">Unread</option>
            <option value="read">Read</option>
          </select>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1 rounded-full border border-[#0F2926] px-3 py-1.5 text-xs font-semibold text-[#0F2926] cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark All Read
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-28 animate-pulse rounded-2xl bg-stone-100" />
      ) : notifications.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-[#FAF8F5] p-6 text-center text-xs text-stone-500">
          No notifications match your filters.
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {Object.entries(grouped).map(([dateKey, items]) => (
            <div key={dateKey} className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                {dateKey}
              </p>
              {items.map((n) => (
                <div
                  key={n._id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3 text-xs ${
                    n.read
                      ? 'border-stone-200 bg-[#FAF8F5] text-stone-600'
                      : 'border-[#0F2926]/30 bg-white text-[#0F2926]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">{n.title}</span>
                      <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-semibold uppercase">
                        {n.category}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          n.priority === 'high'
                            ? 'bg-rose-100 text-rose-800'
                            : n.priority === 'medium'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-sky-100 text-sky-800'
                        }`}
                      >
                        {n.priority}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-stone-500">{n.description}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    {n.targetSectionId && (
                      <button
                        type="button"
                        onClick={() =>
                          document
                            .getElementById(n.targetSectionId!)
                            ?.scrollIntoView({ behavior: 'smooth' })
                        }
                        className="text-[11px] font-semibold text-[#9E7840] hover:underline cursor-pointer"
                      >
                        View
                      </button>
                    )}
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => markRead(n._id)}
                        className="rounded-full border border-stone-300 bg-white px-2.5 py-1 text-[10px] font-semibold text-[#0F2926] cursor-pointer"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
