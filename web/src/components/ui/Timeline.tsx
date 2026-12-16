import type { ReactNode } from 'react';

export type TimelineTone = 'pending' | 'running' | 'success' | 'error' | 'warning' | 'neutral';

export interface TimelineItem {
  id: string;
  title: ReactNode;
  tone: TimelineTone;
  meta?: ReactNode;
  content?: ReactNode;
  marker?: ReactNode;
}

const MARKERS: Record<TimelineTone, string> = {
  pending: 'border-slate-300 bg-white text-slate-400',
  running: 'border-blue-600 bg-blue-50 text-blue-700',
  success: 'border-emerald-600 bg-emerald-600 text-white',
  error: 'border-red-600 bg-red-600 text-white',
  warning: 'border-amber-500 bg-amber-50 text-amber-700',
  neutral: 'border-slate-400 bg-slate-100 text-slate-600',
};

const SYMBOLS: Record<TimelineTone, string> = { pending: '', running: '', success: '✓', error: '!', warning: '–', neutral: '•' };

export function Timeline({ items, label }: { items: TimelineItem[]; label?: string }) {
  return (
    <ol className="relative" aria-label={label}>
      {items.map((item, index) => (
        <li key={item.id} className="relative flex gap-4 pb-6 last:pb-0" data-tone={item.tone}>
          {index < items.length - 1 && <span aria-hidden="true" className="absolute left-4 top-8 -ml-px h-[calc(100%-2rem)] w-0.5 bg-slate-200" />}
          <span
            aria-hidden="true"
            className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold ${MARKERS[item.tone]}`}
          >
            {item.tone === 'running' ? <span className="h-3 w-3 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" /> : (item.marker ?? SYMBOLS[item.tone])}
          </span>
          <div className="min-w-0 flex-1 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="text-sm font-semibold text-slate-900">{item.title}</div>
              {item.meta}
            </div>
            {item.content && <div className="mt-2">{item.content}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}
