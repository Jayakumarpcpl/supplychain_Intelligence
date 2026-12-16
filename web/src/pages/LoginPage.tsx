import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { inputClass } from '../components/PageHeader';
import { SimulatedBanner } from '../components/layout/SimulatedBanner';
import { Button } from '../components/ui/Button';
import { errorMessage } from '../lib/api';
import { ROLE_LABELS, type Role } from '../lib/permissions';

export const DEMO_PASSWORD = 'Demo@1234';

export const DEMO_ACCOUNTS: { role: Role; email: string; description: string }[] = [
  { role: 'ADMIN', email: 'admin@meridian.demo', description: 'Everything, incl. audit log and demo reset' },
  { role: 'PROCUREMENT', email: 'procurement@meridian.demo', description: 'Simulate, approve, close' },
  { role: 'INVENTORY', email: 'inventory@meridian.demo', description: 'Inventory actions' },
  { role: 'PRODUCTION', email: 'production@meridian.demo', description: 'Production actions' },
  { role: 'FINANCE', email: 'finance@meridian.demo', description: 'Finance actions' },
  { role: 'EXECUTIVE', email: 'executive@meridian.demo', description: 'Read-only overview' },
];

function redirectTarget(state: unknown): string {
  if (typeof state === 'object' && state !== null && 'from' in state && typeof state.from === 'string' && state.from.startsWith('/')) return state.from;
  return '/';
}

export function LoginPage() {
  const { login, status } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'authenticated') return <Navigate to={redirectTarget(location.state)} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
      navigate(redirectTarget(location.state), { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const fill = (accountEmail: string) => {
    setEmail(accountEmail);
    setPassword(DEMO_PASSWORD);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <SimulatedBanner />
      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-16 md:grid-cols-2">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">SupplyChainIQ</h1>
          <p className="mt-2 text-sm text-slate-600">
            Supply chain risk &amp; response intelligence on top of your ERP. Agents investigate disruptions and recommend recovery options; people approve.
          </p>
          <form onSubmit={submit} className="mt-8 space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputClass} mt-1`} />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={`${inputClass} mt-1`}
              />
            </div>
            {error && (
              <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
                {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </div>
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Demo accounts</h2>
          <p className="mt-1 text-xs text-slate-500">Simulated demo data. Password for every account: {DEMO_PASSWORD}</p>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
            {DEMO_ACCOUNTS.map((a) => (
              <li key={a.email}>
                <button
                  type="button"
                  onClick={() => fill(a.email)}
                  className="w-full rounded-md border border-slate-200 bg-white px-4 py-2 text-left hover:border-blue-400 hover:bg-blue-50/40"
                  aria-label={`Use demo account ${ROLE_LABELS[a.role]}`}
                >
                  <span className="block text-sm font-medium text-slate-900">{ROLE_LABELS[a.role]}</span>
                  <span className="block text-xs text-slate-500">{a.email}</span>
                  <span className="block text-xs text-slate-400">{a.description}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
