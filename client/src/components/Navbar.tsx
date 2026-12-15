import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  Compass,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  if (location.pathname.startsWith('/admin')) return null;

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[#0F2926] text-white'
        : 'text-stone-700 hover:bg-stone-200/60 hover:text-[#0F2926]'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-[#FAF8F5]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F2926] text-[#C59B5F] shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <span className="font-serif-display text-lg font-bold tracking-tight text-[#0F2926]">
              Aurelia
            </span>
            <span className="ml-1.5 hidden text-xs font-medium uppercase tracking-widest text-[#9E7840] sm:inline">
              Resorts
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          <NavLink to="/" className={navLinkClass} end>
            <Compass className="h-4 w-4" />
            Explore Resorts
          </NavLink>

          {user && (
            <NavLink to="/guest" className={navLinkClass}>
              <LayoutDashboard className="h-4 w-4" />
              Guest Portal
            </NavLink>
          )}

          {user && ['staff', 'manager', 'admin'].includes(user.role) && (
            <NavLink to="/staff" className={navLinkClass}>
              <UserCheck className="h-4 w-4" />
              Front Desk
            </NavLink>
          )}

          {user && ['manager', 'admin'].includes(user.role) && (
            <NavLink to="/manager" className={navLinkClass}>
              <TrendingUp className="h-4 w-4" />
              Manager Analytics
            </NavLink>
          )}

          {user && user.role === 'admin' && (
            <NavLink to="/admin" className={navLinkClass}>
              <ShieldCheck className="h-4 w-4" />
              Super Admin
            </NavLink>
          )}
        </nav>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <div className="hidden sm:flex flex-col items-end text-right">
                <span className="text-xs font-semibold text-[#0F2926]">{user.fullName}</span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-[#9E7840]">
                  <Building2 className="h-3 w-3" />
                  {user.role}
                </span>
              </div>
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </>
          ) : (
            <Link
              to="/auth"
              className="inline-flex items-center gap-2 rounded-full bg-[#0F2926] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#173D38] transition-colors"
            >
              Sign In / Dashboards
            </Link>
          )}
        </div>
      </div>

      {/* Mobile role nav strip */}
      {user && (
        <div className="flex md:hidden items-center gap-1.5 overflow-x-auto border-t border-stone-200/70 px-4 py-2">
          <NavLink to="/" className={navLinkClass} end>
            Explore
          </NavLink>
          <NavLink to="/guest" className={navLinkClass}>
            Guest
          </NavLink>
          {['staff', 'manager', 'admin'].includes(user.role) && (
            <NavLink to="/staff" className={navLinkClass}>
              Front Desk
            </NavLink>
          )}
          {['manager', 'admin'].includes(user.role) && (
            <NavLink to="/manager" className={navLinkClass}>
              Manager
            </NavLink>
          )}
          {user.role === 'admin' && (
            <NavLink to="/admin" className={navLinkClass}>
              Admin
            </NavLink>
          )}
        </div>
      )}
    </header>
  );
}
