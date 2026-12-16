import { useId, type ReactNode } from 'react';
import { useOverlay } from './Drawer';

export interface DialogProps {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg';
}

/** Centered modal. ConfirmDialog builds on it; use it directly for forms (e.g. simulate message). */
export function Dialog({ open, title, onClose, children, footer, size = 'md' }: DialogProps) {
  const titleId = useId();
  const panelRef = useOverlay(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print:hidden">
      <div className="absolute inset-0 bg-slate-900/40" aria-hidden="true" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative max-h-full w-full overflow-y-auto rounded-lg bg-white shadow-xl focus:outline-none ${size === 'lg' ? 'max-w-2xl' : 'max-w-lg'}`}
      >
        <header className="border-b border-slate-200 px-6 py-4">
          <h2 id={titleId} className="text-base font-semibold text-slate-900">
            {title}
          </h2>
        </header>
        <div className="px-6 py-4">{children}</div>
        {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-6 py-4">{footer}</footer>}
      </div>
    </div>
  );
}
