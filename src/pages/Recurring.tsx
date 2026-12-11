import { useMemo, useState } from 'react';
import { CategoryChip, Empty, go, Kpi } from '../components/ui';
import { catMap, detectRecurring } from '../lib/analytics';
import { useStore } from '../lib/store';
import { sum } from '../lib/util';

export function Recurring() {
  const { data, fmt } = useStore();
  const cats = useMemo(() => catMap(data.categories), [data.categories]);
  const all = useMemo(() => detectRecurring(data.transactions, cats), [data.transactions, cats]);
  const [showInactive, setShowInactive] = useState(false);
  const active = all.filter((r) => r.active);
  const list = showInactive ? all : active;

  if (!data.transactions.length) return <Empty title="No data yet"><button className="btn primary" onClick={() => go('import')}>Import a bank statement</button></Empty>;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Recurring payments</h1>
          <p className="subtitle">Subscriptions, bills and other payments that repeat on a schedule — found automatically.</p>
        </div>
        <label className="row small"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Show stopped ({all.length - active.length})</label>
      </div>
      <div className="grid kpis">
        <Kpi label="Active recurring payments" value={active.length} />
        <Kpi label="Per month" value={fmt.money(sum(active.map((r) => r.monthlyCost)))} />
        <Kpi label="Per year" value={fmt.money(sum(active.map((r) => r.yearlyCost)))} />
      </div>
      <div className="notice small">
        💡 Go through this list once a year: for each line ask "did I use this last month?" and "is there a cheaper plan?". Price increases are flagged.
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Payee</th><th>Category</th><th>How often</th><th className="num">Per charge</th><th className="num">Per year</th><th>Last paid</th><th>Status</th></tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.merchant} style={{ cursor: 'pointer' }} onClick={() => go('transactions', { q: r.merchant })}>
                <td><b>{r.merchant}</b><div className="small muted">{r.count} payments</div></td>
                <td><CategoryChip id={r.categoryId} /></td>
                <td>{r.cadence}</td>
                <td className="num">
                  {fmt.money2(r.averageAmount)}
                  {r.priceChange && (
                    <div className="small">
                      <span className={`badge ${r.priceChange.to > r.priceChange.from ? 'warning' : 'good'}`}>
                        {r.priceChange.to > r.priceChange.from ? '▲' : '▼'} was {fmt.money2(r.priceChange.from)}
                      </span>
                    </div>
                  )}
                </td>
                <td className="num">{fmt.money(r.yearlyCost)}</td>
                <td>{r.lastDate}<div className="small muted">{r.active ? `next ≈ ${r.nextExpected}` : ''}</div></td>
                <td>{r.active ? <span className="badge good">active</span> : <span className="badge">stopped</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <div className="empty muted">No recurring payments detected yet. More history helps.</div>}
      </div>
    </div>
  );
}
