import type { ReactNode } from 'react';
import { useStore } from '../lib/store';
import type { Category } from '../lib/types';
import { addMonths } from '../lib/util';

export function CategoryChip({ id }: { id: string }) {
  const { data } = useStore();
  const c = data.categories.find((x) => x.id === id);
  return (
    <span className="cat-chip">
      <span className="dot" style={{ background: c?.color ?? '#ccc' }} />
      {c?.name ?? id}
    </span>
  );
}

export function CategorySelect({ value, onChange, includeAll, className }: {
  value: string;
  onChange: (id: string) => void;
  includeAll?: string;
  className?: string;
}) {
  const { data } = useStore();
  const groups: [string, Category[]][] = [
    ['Expenses', data.categories.filter((c) => c.kind === 'expense')],
    ['Income', data.categories.filter((c) => c.kind === 'income')],
    ['Transfers (not counted as spending)', data.categories.filter((c) => c.kind === 'transfer')],
  ];
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      {includeAll && <option value="">{includeAll}</option>}
      {groups.map(([label, cats]) => (
        <optgroup key={label} label={label}>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

export function Kpi({ label, value, delta }: { label: string; value: ReactNode; delta?: ReactNode }) {
  return (
    <div className="card kpi">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {delta && <div className="delta">{delta}</div>}
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.value} className={o.value === value ? 'on' : ''} onClick={() => onChange(o.value)} role="tab" aria-selected={o.value === value}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export type Period = '12m' | 'ytd' | 'all' | `y${number}`;

export function periodRange(p: Period, lastMonth: string, firstMonth: string): [string, string] {
  if (p === '12m') return [addMonths(lastMonth, -11), lastMonth];
  if (p === 'ytd') return [`${lastMonth.slice(0, 4)}-01`, lastMonth];
  if (p === 'all') return [firstMonth, lastMonth];
  const y = p.slice(1);
  return [`${y}-01`, `${y}-12` < lastMonth ? `${y}-12` : lastMonth];
}

export function PeriodPicker({ value, onChange, firstMonth, lastMonth }: {
  value: Period;
  onChange: (p: Period) => void;
  firstMonth: string;
  lastMonth: string;
}) {
  const years: number[] = [];
  for (let y = +lastMonth.slice(0, 4); y >= +firstMonth.slice(0, 4); y--) years.push(y);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as Period)} aria-label="Period">
      <option value="12m">Last 12 months</option>
      <option value="ytd">This year so far</option>
      {years.map((y) => <option key={y} value={`y${y}`}>{y}</option>)}
      <option value="all">All time</option>
    </select>
  );
}

export function ProgressBar({ value, max }: { value: number; max: number }) {
  const ratio = max > 0 ? value / max : 0;
  const cls = ratio > 1 ? 'bar over' : ratio > 0.85 ? 'bar near' : 'bar';
  return (
    <div className={cls} role="progressbar" aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${Math.min(100, ratio * 100)}%` }} />
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card empty">
      <h2>{title}</h2>
      <div className="muted">{children}</div>
    </div>
  );
}

export function go(route: string, params?: Record<string, string>) {
  const q = params ? '?' + new URLSearchParams(params).toString() : '';
  location.hash = `#/${route}${q}`;
}
