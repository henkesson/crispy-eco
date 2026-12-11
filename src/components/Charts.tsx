import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MonthSummary } from '../lib/analytics';
import type { Fmt } from '../lib/format';

interface TipProps {
  active?: boolean;
  label?: string;
  payload?: { name: string; value: number; color: string }[];
}

function makeTip(fmt: Fmt, extra?: (label: string) => string | null) {
  return function Tip({ active, label, payload }: TipProps) {
    if (!active || !payload?.length || !label) return null;
    const x = extra?.(label);
    return (
      <div className="chart-tip">
        <div className="t">{fmt.monthLong(label)}</div>
        {payload.map((p) => (
          <div className="r" key={p.name}>
            <span className="cat-chip"><span className="dot" style={{ background: p.color }} />{p.name}</span>
            <b className="num">{fmt.money(p.value)}</b>
          </div>
        ))}
        {x && <div className="r muted" style={{ marginTop: 4 }}>{x}</div>}
      </div>
    );
  };
}

export function IncomeExpenseChart({ data, fmt }: { data: MonthSummary[]; fmt: Fmt }) {
  const byMonth = new Map(data.map((d) => [d.month, d]));
  const Tip = makeTip(fmt, (m) => {
    const s = byMonth.get(m);
    return s ? `Net ${fmt.money(s.net)}${s.income > 0 ? ` · kept ${fmt.pct(s.savingsRate)}` : ''}` : null;
  });
  return (
    <>
      <div className="legend">
        <span><span className="dot" style={{ background: 'var(--income)' }} />Income</span>
        <span><span className="dot" style={{ background: 'var(--expense)' }} />Expenses</span>
      </div>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} barGap={2} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="month" tickFormatter={fmt.month} tickLine={false} axisLine={false} minTickGap={16} />
          <YAxis tickFormatter={fmt.compact} tickLine={false} axisLine={false} width={48} />
          <Tooltip content={<Tip />} cursor={{ fill: 'var(--surface-2)' }} />
          <Bar dataKey="income" name="Income" fill="var(--income)" radius={[4, 4, 0, 0]} maxBarSize={18} />
          <Bar dataKey="expenses" name="Expenses" fill="var(--expense)" radius={[4, 4, 0, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </>
  );
}

export function NetChart({ data, fmt }: { data: MonthSummary[]; fmt: Fmt }) {
  const Tip = makeTip(fmt);
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickFormatter={fmt.month} tickLine={false} axisLine={false} minTickGap={16} />
        <YAxis tickFormatter={fmt.compact} tickLine={false} axisLine={false} width={48} />
        <ReferenceLine y={0} stroke="var(--text-2)" />
        <Tooltip content={<Tip />} cursor={{ fill: 'var(--surface-2)' }} />
        <Bar dataKey="net" name="Left over" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function BalanceChart({ data, fmt }: { data: { month: string; balance: number }[]; fmt: Fmt }) {
  const Tip = makeTip(fmt);
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 4, right: 8, left: 4, bottom: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="month" tickFormatter={fmt.month} tickLine={false} axisLine={false} minTickGap={16} />
        <YAxis tickFormatter={fmt.compact} tickLine={false} axisLine={false} width={48} />
        <Tooltip content={<Tip />} />
        <Line dataKey="balance" name="Balance" stroke="var(--accent)" strokeWidth={2} dot={false} activeDot={{ r: 5 }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** One-series horizontal bars (magnitude), so a single hue; category dot carries identity. */
export function CategoryBars({ rows, fmt, onPick }: {
  rows: { id: string; name: string; color: string; value: number; share: number }[];
  fmt: Fmt;
  onPick?: (id: string) => void;
}) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="cat-bars">
      {rows.map((r) => (
        <div key={r.id} className="row-bar" onClick={() => onPick?.(r.id)} title={`${r.name}: ${fmt.money(r.value)} (${fmt.pct(r.share)})`}>
          <span className="cat-chip"><span className="dot" style={{ background: r.color }} />{r.name}</span>
          <div className="track"><div className="fill" style={{ width: `${(r.value / max) * 100}%` }} /></div>
          <span className="num">{fmt.money(r.value)} <span className="muted small">{fmt.pct(r.share)}</span></span>
        </div>
      ))}
    </div>
  );
}
