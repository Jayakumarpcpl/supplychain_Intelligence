export interface ProgressBarProps {
  value: number;
  max: number;
  label: string;
}

export function progressPercent(value: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((value / max) * 100)));
}

export function ProgressBar({ value, max, label }: ProgressBarProps) {
  const pct = progressPercent(value, max);
  return (
    <div className="flex items-center gap-2">
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="h-2 w-20 overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full ${pct === 100 ? 'bg-emerald-600' : 'bg-blue-600'}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs tabular-nums text-slate-600">
        {value}/{max}
      </span>
    </div>
  );
}
