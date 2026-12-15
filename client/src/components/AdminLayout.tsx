import { ReactNode, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  CalendarDays,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  Users,
  X,
  Building2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { adminNavigation } from '../lib/adminOverview.js';

const icons = {
  overview: LayoutDashboard,
  users: Users,
  resorts: Building2,
  bookings: CalendarDays,
  audit: ShieldCheck,
  monitoring: Activity,
  analytics: Activity,
};

export function AdminLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="flex min-h-screen bg-[#F5F4F0] text-stone-800">
      {mobileOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col bg-[#102A27] text-white transition-transform lg:static lg:z-auto lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-20 items-center justify-between border-b border-white/10 px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#C59B5F] text-[#102A27]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="font-serif-display text-lg font-bold">Aurelia</p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#CBB58E]">
                Platform Admin
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close navigation"
            className="rounded-lg p-2 text-white/70 hover:bg-white/10 lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Admin navigation" className="flex-1 space-y-1 px-3 py-6">
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40">
            Workspace
          </p>
          {adminNavigation.map((item) => {
            const Icon = icons[item.id as keyof typeof icons];
            return (
              <NavLink
                key={item.id}
                to={item.href}
                end={item.id === 'overview'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `group flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-white text-[#102A27] shadow-sm'
                      : 'text-white/70 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="rounded-xl bg-white/5 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-white/90">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Platform operations
            </div>
            <p className="mt-1 pl-4 text-[11px] text-white/50">Global resort governance</p>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-stone-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
              className="rounded-lg border border-stone-200 p-2 text-stone-700 hover:bg-stone-50 lg:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-sm font-semibold text-[#102A27]">Platform control center</p>
              <p className="hidden text-[11px] text-stone-500 sm:block">Resort Booking System</p>
            </div>
          </div>

          <details className="relative">
            <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full border border-stone-200 bg-white py-1.5 pl-1.5 pr-3 hover:bg-stone-50">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#102A27] text-xs font-bold text-white">
                {user?.fullName?.charAt(0).toUpperCase() || 'A'}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block text-xs font-semibold text-stone-800">{user?.fullName}</span>
                <span className="block text-[10px] uppercase tracking-wider text-stone-500">Administrator</span>
              </span>
              <ChevronDown className="h-4 w-4 text-stone-500" />
            </summary>
            <div className="absolute right-0 mt-2 w-56 rounded-xl border border-stone-200 bg-white p-2 shadow-lg">
              <div className="border-b border-stone-100 px-3 py-2">
                <p className="text-xs font-semibold text-stone-800">{user?.fullName}</p>
                <p className="truncate text-[11px] text-stone-500">{user?.email}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </div>
          </details>
        </header>
        <main className="min-w-0 flex-1 px-3 py-2 sm:px-5 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
