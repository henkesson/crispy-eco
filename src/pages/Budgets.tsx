import { useMemo, useState } from 'react';
import { Empty, go, ProgressBar } from '../components/ui';
import { catMap, latestMonth, monthlySummaries, typicalMonthlySpend } from '../lib/analytics';
import { UNCATEGORIZED } from '../lib/defaults';
import { useStore } from '../lib/store';
import { addMonths, monthKey, sum } from '../lib/util';

/** Categories considered essential ("needs") for the 50/30/20 split. */
const NEEDS = new Set(['housing', 'utilities', 'groceries', 'transport', 'car', 'insurance', 'loans', 'health', 'kids', 'fees', 'taxes']);

export function Budgets() {
  const { data, fmt, setBudget } = useStore();
  const cats = useMemo(() => catMap(data.categories), [data.categories]);
  const last = latestMonth(data.transactions);
  const [month, setMonth] = useState(last);

  const firstMonth = useMemo(() => data.transactions.reduce((m, t) => (monthKey(t.date) < m ? monthKey(t.date) : m), last), [data.transactions, last]);
  const summaries = useMemo(() => monthlySummaries(data.transactions, cats, firstMonth, last), [data.transactions, cats, firstMonth, last]);
  // typical = median of the 6 months before the selected month
  const before = useMemo(() => summaries.filter((s) => s.month < month).slice(-6), [summaries, month]);
  const typical = useMemo(() => typicalMonthlySpend(before, 6), [before]);
  const current = summaries.find((s) => s.month === month);
  const budgets = new Map(data.budgets.map((b) => [b.categoryId, b.monthly]));
  const expenseCats = data.categories.filter((c) => c.kind === 'expense' && c.id !== UNCATEGORIZED);

  if (!data.transactions.length) return <Empty title="No data yet"><button className="btn primary" onClick={() => go('import')}>Import a bank statement</button></Empty>;

  const rows = expenseCats
    .map((c) => ({ c, spent: Math.max(0, current?.byCategory[c.id] ?? 0), budget: budgets.get(c.id) ?? 0, typical: typical[c.id] ?? 0 }))
    .sort((a, b) => b.budget - a.budget || b.typical - a.typical);
  const budgeted = rows.filter((r) => r.budget > 0);
  const totalBudget = sum(budgeted.map((r) => r.budget));
  const totalSpentBudgeted = sum(budgeted.map((r) => r.spent));
  const typIncome = before.length ? sum(before.map((s) => s.income)) / before.length : 0;
  const isCurrent = month === last;
  const lastTxDate = data.transactions.reduce((m, t) => (t.date > m ? t.date : m), '');
  const dayOfMonth = isCurrent ? +lastTxDate.slice(8, 10) : 30;
  const monthProgress = Math.min(1, dayOfMonth / 30);

  const fillFromTypical = (factor: number) => {
    for (const r of rows) if (r.typical > 0) setBudget({ categoryId: r.c.id, monthly: Math.round((r.typical * factor) / 100) * 100 });
  };

  // 50/30/20 based on typical month
  const needs = sum(Object.entries(typical).filter(([k]) => NEEDS.has(k)).map(([, v]) => v));
  const wants = sum(Object.entries(typical).filter(([k]) => !NEEDS.has(k) && cats.get(k)?.kind === 'expense').map(([, v]) => v));
  const savingsLeft = typIncome - needs - wants;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Budgets</h1>
          <p className="subtitle">Set a monthly limit per category and track how you're doing.</p>
        </div>
        <div className="row">
          <button className="btn small" onClick={() => setMonth(addMonths(month, -1))} disabled={month <= firstMonth}>←</button>
          <b style={{ minWidth: 130, textAlign: 'center' }}>{fmt.monthLong(month)}</b>
          <button className="btn small" onClick={() => setMonth(addMonths(month, 1))} disabled={month >= last}>→</button>
        </div>
      </div>

      {typIncome > 0 && (
        <div className="card">
          <h2>Your typical month vs the 50/30/20 guideline</h2>
          <p className="muted small" style={{ marginTop: -6 }}>Median of the 6 months before {fmt.monthLong(month)}. Guideline: 50% needs, 30% wants, 20% savings.</p>
          <table>
            <thead><tr><th></th><th className="num">Amount</th><th className="num">Share of income</th><th className="num">Guideline</th><th></th></tr></thead>
            <tbody>
              {[
                ['Needs (housing, food, transport, insurance, taxes…)', needs, 0.5, needs / typIncome <= 0.5],
                ['Wants (restaurants, shopping, fun…)', wants, 0.3, wants / typIncome <= 0.3],
                ['Left to save', savingsLeft, 0.2, savingsLeft / typIncome >= 0.2],
              ].map(([label, v, g, ok]) => (
                <tr key={label as string}>
                  <td>{label as string}</td>
                  <td className="num">{fmt.money(v as number)}</td>
                  <td className="num">{fmt.pct((v as number) / typIncome)}</td>
                  <td className="num">{fmt.pct(g as number)}</td>
                  <td>{ok ? <span className="badge good">✓ on track</span> : <span className="badge warning">! off target</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card row">
        <div>
          <div className="muted small">Budgeted categories this month</div>
          <div style={{ fontSize: 22, fontWeight: 650 }}>{fmt.money(totalSpentBudgeted)} <span className="muted" style={{ fontSize: 15 }}>of {fmt.money(totalBudget)}</span></div>
        </div>
        <div style={{ flex: '1 1 200px' }}><ProgressBar value={totalSpentBudgeted} max={totalBudget} /></div>
        <span className="spacer" />
        <span className="muted small">Quick start:</span>
        <button className="btn small" onClick={() => fillFromTypical(1)}>Budget = typical spend</button>
        <button className="btn small" onClick={() => fillFromTypical(0.9)}>Typical − 10%</button>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Category</th><th className="num">Typical / month</th><th className="num">Budget</th><th className="num">Spent</th><th style={{ width: '22%' }}>Progress</th><th className="num">Left</th></tr>
          </thead>
          <tbody>
            {rows.map(({ c, spent, budget, typical }) => {
              const left = budget - spent;
              const pace = budget > 0 && isCurrent && spent > budget * monthProgress * 1.15 && spent <= budget;
              return (
                <tr key={c.id}>
                  <td>
                    <a href={`#/transactions?category=${c.id}&from=${month}&to=${month}`} className="cat-chip" style={{ color: 'inherit', textDecoration: 'none' }}>
                      <span className="dot" style={{ background: c.color }} />{c.name}
                    </a>
                  </td>
                  <td className="num muted">{typical ? fmt.money(typical) : '–'}</td>
                  <td className="num">
                    <input type="number" min={0} step={100} defaultValue={budget || ''} key={`${c.id}-${budget}`} placeholder="–"
                      style={{ width: 110, textAlign: 'right' }}
                      onBlur={(e) => { const v = Number(e.target.value) || 0; if (v !== budget) setBudget({ categoryId: c.id, monthly: v }); }}
                      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
                  </td>
                  <td className="num">{spent ? fmt.money(spent) : '–'}</td>
                  <td>{budget > 0 && <ProgressBar value={spent} max={budget} />}</td>
                  <td className="num">
                    {budget > 0 && (left >= 0
                      ? <span>{fmt.money(left)}{pace && <span className="badge warning" style={{ marginLeft: 6 }}>fast pace</span>}</span>
                      : <span className="badge critical">{fmt.money(-left)} over</span>)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
