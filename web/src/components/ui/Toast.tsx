import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastInput {
  title: string;
  message?: string;
  details?: string[];
  tone?: ToastTone;
  action?: { label: string; to: string };
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: number;
}

interface ToastApi {
  show(toast: ToastInput): void;
}

const ToastContext = createContext<ToastApi | null>(null);

const TONES: Record<ToastTone, string> = {
  info: 'border-l-blue-600',
  success: 'border-l-emerald-600',
  warning: 'border-l-amber-500',
  error: 'border-l-red-600',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const show = useCallback(
    (toast: ToastInput) => {
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-3), { ...toast, id }]);
      window.setTimeout(() => dismiss(id), toast.durationMs ?? (toast.tone === 'error' || toast.tone === 'warning' ? 10_000 : 5_000));
    },
    [dismiss],
  );

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 print:hidden">
        {toasts.map((t) => (
          <div key={t.id} role="status" className={`pointer-events-auto rounded-md border border-l-4 border-slate-200 bg-white p-4 shadow-lg ${TONES[t.tone ?? 'info']}`}>
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-slate-900">{t.title}</p>
              <button type="button" aria-label="Dismiss notification" className="text-slate-400 hover:text-slate-700" onClick={() => dismiss(t.id)}>
                ✕
              </button>
            </div>
            {t.message && <p className="mt-1 text-sm text-slate-700">{t.message}</p>}
            {t.details && t.details.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-xs text-slate-600">
                {t.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
            {t.action && (
              <Link to={t.action.to} onClick={() => dismiss(t.id)} className="mt-2 inline-block text-sm font-medium text-blue-700 hover:underline">
                {t.action.label} →
              </Link>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
