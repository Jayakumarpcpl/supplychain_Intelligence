import { useQuery } from '@tanstack/react-query';
import { fetchHealth } from './lib/api';

export function ApiStatus() {
  const { data, isLoading, isError } = useQuery({ queryKey: ['health'], queryFn: fetchHealth });

  if (isLoading) return <span className="text-slate-500">Checking API…</span>;
  if (isError || !data) return <span className="text-red-700">API unreachable</span>;
  return <span className="text-emerald-700">API status: {data.status}</span>;
}

export default function App() {
  return (
    <main className="mx-auto max-w-4xl p-8">
      <h1 className="text-2xl font-semibold">SupplyChainIQ</h1>
      <p className="mt-1 text-sm text-slate-600">Supply chain risk &amp; response platform</p>
      <div className="mt-6 rounded border border-slate-200 bg-white p-4 text-sm">
        <ApiStatus />
      </div>
    </main>
  );
}
