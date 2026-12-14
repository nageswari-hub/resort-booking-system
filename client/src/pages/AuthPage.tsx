import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, ShieldCheck, Sparkles, TrendingUp, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEMO_PERSONAS = [
  {
    role: 'Guest Portal',
    email: 'guest@aurelia.com',
    desc: 'Browse bookings, cancel stays, request concierge & spa services.',
    icon: Sparkles,
  },
  {
    role: 'Front-Desk Staff',
    email: 'staff@aurelia.com',
    desc: 'Manage check-ins, check-outs, housekeeping matrix, and service tickets.',
    icon: UserCheck,
  },
  {
    role: 'Resort Manager',
    email: 'manager@aurelia.com',
    desc: 'Live Occupancy, ADR, RevPAR analytics, inventory & seasonal pricing rules.',
    icon: TrendingUp,
  },
  {
    role: 'Super Admin',
    email: 'admin@aurelia.com',
    desc: 'Multi-resort onboarding, RBAC user roles, global ledger & Atlas diagnostics.',
    icon: ShieldCheck,
  },
];

export function AuthPage() {
  const { login, register, roleHomePath } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user =
        mode === 'login'
          ? await login(email, password)
          : await register(fullName, email, password, phone);
      navigate(roleHomePath(user.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setError('');
    setBusy(true);
    try {
      const user = await login(demoEmail, 'Password123!');
      navigate(roleHomePath(user.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12">
      {/* Left: Form */}
      <div className="rounded-3xl border border-stone-200 bg-white p-7 shadow-sm lg:col-span-5">
        <div className="flex gap-2 rounded-full bg-[#FAF8F5] p-1">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex-1 rounded-full py-2 text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-[#0F2926] text-white' : 'text-stone-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`flex-1 rounded-full py-2 text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'register' ? 'bg-[#0F2926] text-white' : 'text-stone-600'
            }`}
          >
            Create Guest Account
          </button>
        </div>

        <h1 className="mt-6 font-serif-display text-2xl font-bold text-[#0F2926]">
          {mode === 'login' ? 'Welcome back to Aurelia' : 'Join Aurelia Resorts'}
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          {mode === 'login'
            ? 'Access your personal guest portal or hospitality operations workspace.'
            : 'Create a guest profile to book suites and manage stays.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Elena Vance"
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-[#0F2926] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
                  Phone (Optional)
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 415 555 0192"
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-[#0F2926] focus:outline-none"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-[#0F2926] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-[#0F2926] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-full bg-[#0F2926] py-3 text-sm font-semibold text-white hover:bg-[#173D38] disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>
      </div>

      {/* Right: 1-Click Demo Dashboards */}
      <div className="rounded-3xl border border-stone-200 bg-[#0F2926] p-7 text-white lg:col-span-7">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#E5C697]">
          <KeyRound className="h-3.5 w-3.5" />
          Instant Dashboard Explorer
        </div>
        <h2 className="mt-3 font-serif-display text-2xl font-bold sm:text-3xl">
          1-Click Sign In to Any of the 4 Dashboards
        </h2>
        <p className="mt-2 text-sm text-stone-300">
          Select a seeded persona below to immediately test Guest, Front-Desk Staff, Resort Manager,
          or Super-Admin workflows (password: <code className="text-[#E5C697]">Password123!</code>).
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {DEMO_PERSONAS.map((p) => {
            const Icon = p.icon;
            return (
              <button
                key={p.email}
                type="button"
                disabled={busy}
                onClick={() => handleDemoLogin(p.email)}
                className="group flex flex-col justify-between rounded-2xl border border-white/15 bg-white/5 p-5 text-left transition-all hover:border-[#C59B5F] hover:bg-white/10 cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="rounded-xl bg-[#C59B5F]/20 p-2 text-[#E5C697]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E5C697] opacity-80 group-hover:opacity-100">
                      Launch →
                    </span>
                  </div>
                  <h3 className="mt-3 text-base font-bold text-white">{p.role}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-stone-300">{p.desc}</p>
                </div>
                <p className="mt-3 font-mono text-[11px] text-stone-400">{p.email}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
