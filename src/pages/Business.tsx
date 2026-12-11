import { useMemo, useState } from 'react';
import { CategoryChip, go, Kpi } from '../components/ui';
import { hasTag } from '../lib/categorize';
import { BUSINESS_TAG } from '../lib/defaults';
import { useStore } from '../lib/store';
import { sum } from '../lib/util';

export function Business() {
  const { data, fmt, setTag, updateTransaction } = useStore();
  const tagged = useMemo(() => data.transactions.filter((t) => hasTag(t, BUSINESS_TAG)), [data.transactions]);
  const years = useMemo(() => [...new Set(tagged.map((t) => t.date.slice(0, 4)))].sort().reverse(), [tagged]);
  const [year, setYear] = useState(years[0] ?? String(new Date().getFullYear()));
  const list = useMemo(() => tagged.filter((t) => t.date.startsWith(year)).sort((a, b) => a.date.localeCompare(b.date)), [tagged, year]);

  const costs = list.filter((t) => t.amount < 0);
  const income = list.filter((t) => t.amount > 0);
  const totalCosts = -sum(costs.map((t) => t.amount));
  const totalIncome = sum(income.map((t) => t.amount));
  const byCat = new Map<string, number>();
  for (const t of costs) byCat.set(t.categoryId, (byCat.get(t.categoryId) ?? 0) - t.amount);
  const missingNotes = list.filter((t) => !t.note?.trim()).length;
  const catName = (id: string) => data.categories.find((c) => c.id === id)?.name ?? id;

  const exportCsv = () => {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const lines = [
      'Datum;Beskrivning;Kategori;Belopp;Anteckning;Konto',
      ...list.map((t) => [t.date, esc(t.description), esc(catName(t.categoryId)), t.amount.toFixed(2).replace('.', ','), esc(t.note ?? ''), esc(t.account)].join(';')),
      '',
      `;Summa kostnader;;${(-totalCosts).toFixed(2).replace('.', ',')};;`,
      `;Summa intäkter;;${totalIncome.toFixed(2).replace('.', ',')};;`,
    ];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' }));
    a.download = `enskild-firma-${year}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  if (!tagged.length) {
    return (
      <div className="stack">
        <div>
          <h1>Enskild firma</h1>
          <p className="subtitle">Keep track of purchases and income that belong to your business.</p>
        </div>
        <div className="card">
          <h2>How to tag business transactions</h2>
          <ol className="muted" style={{ lineHeight: 1.8, margin: 0, paddingLeft: 20 }}>
            <li>Go to <a href="#/transactions">Transactions</a> and click the faint <b>🏢</b> button on a row — it turns into <b>🏢 Firma</b>.</li>
            <li>For things you always buy for the business (e.g. Adobe, a coworking space), click <b>Create rule</b> in the pop-up so future imports are tagged automatically.</li>
            <li>To tag many at once, tick the checkboxes and choose <b>🏢 Tag as firma</b>.</li>
            <li>Come back here for yearly totals, add a note for each purchase, and export a CSV for your bookkeeping.</li>
          </ol>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Enskild firma</h1>
          <p className="subtitle">Transactions tagged 🏢 as business, per year.</p>
        </div>
        <div className="row">
          <select value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year">
            {years.map((y) => <option key={y}>{y}</option>)}
          </select>
          <button className="btn" onClick={exportCsv} disabled={!list.length}>Export {year} (.csv)</button>
        </div>
      </div>

      <div className="grid kpis">
        <Kpi label="Business costs" value={fmt.money(totalCosts)} delta={`${costs.length} purchases`} />
        <Kpi label="Business income" value={fmt.money(totalIncome)} delta={`${income.length} payments in`} />
        <Kpi label="Result" value={fmt.money(totalIncome - totalCosts)} delta="Income − costs (incl. moms)" />
      </div>

      <div className="notice warning small">
        Amounts are what left your account, <b>including moms (VAT)</b>. If your firma is VAT-registered, your bookkeeping splits out the VAT. Keep a receipt for every purchase. A bank line alone isn't enough documentation for Skatteverket. Add a note on what each purchase was for.
        {missingNotes > 0 && <> <b>{missingNotes} transactions have no note yet.</b></>}
      </div>

      {byCat.size > 0 && (
        <div className="card">
          <h2>Costs by category</h2>
          <table>
            <tbody>
              {[...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([id, v]) => (
                <tr key={id}><td><CategoryChip id={id} /></td><td className="num">{fmt.money(v)}</td><td className="num muted">{fmt.pct(v / (totalCosts || 1))}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="table-wrap">
        <table>
          <thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Note (what was it for?)</th><th className="num">Amount</th><th></th></tr></thead>
          <tbody>
            {list.map((t) => (
              <tr key={t.id}>
                <td style={{ whiteSpace: 'nowrap' }}>{t.date}</td>
                <td>{t.description}</td>
                <td><CategoryChip id={t.categoryId} /></td>
                <td>
                  <input type="text" defaultValue={t.note ?? ''} key={t.note ?? ''} placeholder="e.g. new laptop for client work"
                    style={{ width: '100%', minWidth: 180 }}
                    onBlur={(e) => e.target.value !== (t.note ?? '') && updateTransaction(t.id, { note: e.target.value || undefined })}
                    onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
                </td>
                <td className={`num ${t.amount > 0 ? 'pos' : ''}`}>{fmt.money2(t.amount)}</td>
                <td className="num"><button className="btn small" title="Make private again" onClick={() => setTag([t.id], BUSINESS_TAG, false)}>Untag</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <div className="empty muted">Nothing tagged in {year}.</div>}
      </div>
      <p className="small muted">Tip: <a href="#/transactions" onClick={() => go('transactions')}>tag more on the Transactions page</a>. Tag rules are listed under Settings → Rules.</p>
    </div>
  );
}
