import { useMemo } from 'react';
import { Empty, go } from '../components/ui';
import { generateInsights } from '../lib/analytics';
import { useStore } from '../lib/store';

const ICON = { good: '✅', warning: '⚠️', critical: '⛔', info: '💡' } as const;
const LABEL = { good: 'Good', warning: 'Watch', critical: 'Act now', info: 'Tip' } as const;

export function Insights() {
  const { data, fmt } = useStore();
  const insights = useMemo(() => generateInsights(data.transactions, data.categories, fmt.money), [data.transactions, data.categories, fmt]);
  if (!data.transactions.length) return <Empty title="No data yet"><button className="btn primary" onClick={() => go('import')}>Import a bank statement</button></Empty>;
  return (
    <div className="stack">
      <div>
        <h1>Insights & suggestions</h1>
        <p className="subtitle">Generated from your own history. The more transactions are categorized, the better these get.</p>
      </div>
      {insights.map((i) => (
        <div key={i.id} className={`card insight ${i.tone}`}>
          <h3><span aria-hidden>{ICON[i.tone]}</span> {i.title} <span className={`badge ${i.tone === 'info' ? '' : i.tone}`}>{LABEL[i.tone]}</span></h3>
          <p>{i.body}</p>
        </div>
      ))}
      {!insights.length && <div className="card muted">Not enough data for insights yet — import at least a few months.</div>}
      <div className="card">
        <h2>General habits that work</h2>
        <ul className="muted" style={{ lineHeight: 1.7, margin: 0, paddingLeft: 18 }}>
          <li><b>Pay yourself first:</b> set up an automatic transfer to savings on payday, so saving isn't what's left over.</li>
          <li><b>Buffer first, then invest:</b> aim for 3 months of spending in an accessible savings account.</li>
          <li><b>Fixed costs are the big lever:</b> renegotiate electricity, mobile, insurance and loan rates once a year.</li>
          <li><b>Use a 48-hour rule</b> for unplanned purchases above a set amount.</li>
          <li><b>Invest long-term in low-fee index funds</b> (e.g. in an ISK account) — fees compound just like returns.</li>
        </ul>
      </div>
    </div>
  );
}
