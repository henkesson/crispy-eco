import { useMemo, useState } from 'react';
import { BalanceChart, CategoryBars, IncomeExpenseChart, NetChart } from '../components/Charts';
import { Empty, go, Kpi, PeriodPicker, periodRange, type Period } from '../components/ui';
import { balanceSeries, catMap, generateInsights, latestMonth, monthlySummaries, topMerchants, totals } from '../lib/analytics';
import { lastCompleteMonth } from '../lib/advisor';
import { useStore } from '../lib/store';
import { addMonths, monthKey } from '../lib/util';

export function Overview() {
  const { data, fmt } = useStore();
  const [period, setPeriod] = useState<Period>('12m');
  const txs = data.transactions;
  const cats = useMemo(() => catMap(data.categories), [data.categories]);

  const firstMonth = useMemo(() => (txs.length ? monthKey(txs.reduce((m, t) => (t.date < m ? t.date : m), txs[0].date)) : ''), [txs]);
  const lastMonth = useMemo(() => latestMonth(txs), [txs]);
  const [from, to] = periodRange(period, lastMonth, firstMonth || lastMonth);
  const clampedFrom = from < firstMonth ? firstMonth : from;

  const summaries = useMemo(() => monthlySummaries(txs, cats, clampedFrom, to), [txs, cats, clampedFrom, to]);
  const t = useMemo(() => totals(summaries), [summaries]);
  const prevLen = summaries.length;
  const prev = useMemo(() => {
    const pFrom = addMonths(clampedFrom, -prevLen);
    if (pFrom < firstMonth) return null;
    return totals(monthlySummaries(txs, cats, pFrom, addMonths(clampedFrom, -1)));
  }, [txs, cats, clampedFrom, prevLen, firstMonth]);
  const balance = useMemo(() => balanceSeries(txs).filter((b) => b.month >= clampedFrom && b.month <= to), [txs, clampedFrom, to]);
  const periodTxs = useMemo(() => txs.filter((x) => monthKey(x.date) >= clampedFrom && monthKey(x.date) <= to), [txs, clampedFrom, to]);
  const merchants = useMemo(() => topMerchants(periodTxs, cats, 8), [periodTxs, cats]);
  const checkInMonth = lastCompleteMonth(data);
  const checkInDue = !!checkInMonth && !(data.checkins ?? []).some((c) => c.month === checkInMonth);
  const openActions = (data.actions ?? []).filter((a) => a.status === 'open').length;
  const topInsights = useMemo(() => generateInsights(txs, data.categories, fmt.money).slice(0, 3), [txs, data.categories, fmt]);

  if (!txs.length) {
    return (
      <Empty title="Welcome to Crispy Eco 👋">
        <p>Import your bank statement (CSV) to see where your money goes, set budgets, find subscriptions and get suggestions to improve.</p>
        <p>Everything stays in this browser — nothing is uploaded anywhere.</p>
        <p><button className="btn primary" onClick={() => go('import')}>Import a bank statement</button></p>
        <p className="small">Already used Crispy Eco in the browser? In the browser version go to Settings → <b>Download backup</b>, then here go to <a href="#/settings">Settings</a> → <b>Restore backup</b>.</p>
      </Empty>
    );
  }

  const catRows = Object.entries(t.byCategory)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([id, value]) => ({ id, value, name: cats.get(id)?.name ?? id, color: cats.get(id)?.color ?? '#ccc', share: value / (t.expenses || 1) }));

  const delta = (now: number, before: number | undefined, goodWhenUp: boolean) => {
    if (before === undefined || before === 0) return undefined;
    const d = (now - before) / Math.abs(before);
    const up = d >= 0;
    const good = up === goodWhenUp;
    return <span className={good ? 'pos' : ''}>{up ? '▲' : '▼'} {Math.abs(d * 100).toFixed(0)}% vs previous period</span>;
  };
  const months = summaries.length || 1;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Overview</h1>
          <p className="subtitle">{fmt.monthLong(clampedFrom)} – {fmt.monthLong(to)} · {periodTxs.length} transactions</p>
        </div>
        <PeriodPicker value={period} onChange={setPeriod} firstMonth={firstMonth} lastMonth={lastMonth} />
      </div>

      {checkInDue && (
        <div className="notice row">
          <span>📅 <b>{fmt.monthLong(checkInMonth)}</b> is complete. Time for your monthly check-in with Claude{openActions ? `, including your ${openActions} open action${openActions > 1 ? 's' : ''}` : ''}.</span>
          <span className="spacer" />
          <button className="btn small primary" onClick={() => go('ask', { tab: 'checkin' })}>Start check-in</button>
        </div>
      )}

      <div className="grid kpis">
        <Kpi label="Income" value={fmt.money(t.income)} delta={delta(t.income, prev?.income, true) ?? `${fmt.money(t.income / months)} / month`} />
        <Kpi label="Spending" value={fmt.money(t.expenses)} delta={delta(t.expenses, prev?.expenses, false) ?? `${fmt.money(t.expenses / months)} / month`} />
        <Kpi label="Left over" value={<span className={t.net >= 0 ? 'pos' : ''}>{fmt.money(t.net)}</span>} delta={`${fmt.money(t.net / months)} / month`} />
        <Kpi label="Savings rate" value={fmt.pct(t.savingsRate)} delta={prev ? `Previous period: ${fmt.pct(prev.savingsRate)}` : 'Target: 20%+'} />
        {t.saved > 0 && <Kpi label="Moved to savings" value={fmt.money(t.saved)} delta="Transfers to savings & investments" />}
      </div>

      {topInsights.length > 0 && (
        <div className="card">
          <div className="row" style={{ marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>Top suggestions</h2>
            <span className="spacer" />
            <button className="btn small" onClick={() => go('ask')}>✨ Ask Claude</button>
            <button className="btn small" onClick={() => go('insights')}>All insights →</button>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
            {topInsights.map((i) => <li key={i.id}><b>{i.title}.</b> <span className="muted">{i.body}</span></li>)}
          </ul>
        </div>
      )}

      <div className="card">
        <h2>Income vs spending per month</h2>
        <IncomeExpenseChart data={summaries} fmt={fmt} />
      </div>

      <div className="grid cols-2">
        <div className="card">
          <h2>Left over each month</h2>
          <NetChart data={summaries} fmt={fmt} />
        </div>
        {balance.length > 1 ? (
          <div className="card">
            <h2>Account balance</h2>
            <BalanceChart data={balance} fmt={fmt} />
          </div>
        ) : (
          <div className="card">
            <h2>Average month</h2>
            <table>
              <tbody>
                <tr><td>Income</td><td className="num">{fmt.money(t.income / months)}</td></tr>
                <tr><td>Spending</td><td className="num">{fmt.money(t.expenses / months)}</td></tr>
                <tr><td><b>Left over</b></td><td className="num"><b>{fmt.money(t.net / months)}</b></td></tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid cols-2">
        <div className="card">
          <h2>Where the money went</h2>
          <CategoryBars rows={catRows} fmt={fmt} onPick={(id) => go('transactions', { category: id, from: clampedFrom, to })} />
        </div>
        <div className="card">
          <h2>Top merchants</h2>
          <table>
            <thead><tr><th>Merchant</th><th className="num">Visits</th><th className="num">Total</th></tr></thead>
            <tbody>
              {merchants.map((m) => (
                <tr key={m.merchant} style={{ cursor: 'pointer' }} onClick={() => go('transactions', { q: m.merchant, from: clampedFrom, to })}>
                  <td><span className="cat-chip"><span className="dot" style={{ background: cats.get(m.categoryId)?.color }} />{m.merchant}</span></td>
                  <td className="num">{m.count}</td>
                  <td className="num">{fmt.money(m.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
