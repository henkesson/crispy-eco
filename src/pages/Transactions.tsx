import { useEffect, useMemo, useState } from 'react';
import { CategoryChip, CategorySelect } from '../components/ui';
import { hasTag, merchantKey, ruleMatches } from '../lib/categorize';
import { BUSINESS_TAG, UNCATEGORIZED } from '../lib/defaults';
import { useStore } from '../lib/store';
import type { Transaction } from '../lib/types';
import { monthKey, sum } from '../lib/util';

type SortKey = 'date' | 'amount' | 'description';

function readParams() {
  const q = location.hash.split('?')[1] ?? '';
  return new URLSearchParams(q);
}

/** A rule pattern that literally matches this description. */
export function suggestPattern(description: string): string {
  const key = merchantKey(description).toLowerCase();
  const words = key.split(' ');
  for (let n = words.length; n > 0; n--) {
    const p = words.slice(0, n).join(' ');
    if (ruleMatches({ id: 'x', pattern: p, matchType: 'contains', categoryId: '' }, description, -1)) return p;
  }
  return words[0] ?? description.toLowerCase();
}

/** Either a category change (categoryId) or a business tag (tag) waiting for "make it a rule?" */
interface Pending { tx: Transaction; categoryId?: string; tag?: string; pattern: string }

export function Transactions() {
  const { data, fmt, setCategoryFor, setTag, addRule, updateTransaction } = useStore();
  const p = readParams();
  const [q, setQ] = useState(p.get('q') ?? '');
  const [category, setCategory] = useState(p.get('category') ?? '');
  const [from, setFrom] = useState(p.get('from') ?? '');
  const [to, setTo] = useState(p.get('to') ?? '');
  const [direction, setDirection] = useState<'' | 'in' | 'out'>('');
  const [account, setAccount] = useState('');
  const [business, setBusiness] = useState<'' | 'yes' | 'no'>(p.get('business') === '1' ? 'yes' : '');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'date', desc: true });
  const [limit, setLimit] = useState(200);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    const onHash = () => {
      const p = readParams();
      setQ(p.get('q') ?? ''); setCategory(p.get('category') ?? ''); setFrom(p.get('from') ?? ''); setTo(p.get('to') ?? '');
      setBusiness(p.get('business') === '1' ? 'yes' : '');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const accounts = useMemo(() => [...new Set(data.transactions.map((t) => t.account))], [data.transactions]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = data.transactions.filter((t) => {
      if (category && t.categoryId !== category) return false;
      if (from && monthKey(t.date) < from.slice(0, 7)) return false;
      if (to && monthKey(t.date) > to.slice(0, 7)) return false;
      if (direction === 'in' && t.amount <= 0) return false;
      if (direction === 'out' && t.amount >= 0) return false;
      if (account && t.account !== account) return false;
      if (business === 'yes' && !hasTag(t, BUSINESS_TAG)) return false;
      if (business === 'no' && hasTag(t, BUSINESS_TAG)) return false;
      if (needle) {
        const hay = (t.description + ' ' + (t.note ?? '')).toLowerCase();
        if (!hay.includes(needle) && !merchantKey(t.description).toLowerCase().includes(needle) && String(Math.abs(t.amount)) !== needle) return false;
      }
      return true;
    });
    const dir = sort.desc ? -1 : 1;
    return list.sort((a, b) => {
      const c = sort.key === 'amount' ? a.amount - b.amount : sort.key === 'description' ? a.description.localeCompare(b.description) : a.date.localeCompare(b.date);
      return c * dir;
    });
  }, [data.transactions, q, category, from, to, direction, account, business, sort]);

  const totalIn = sum(filtered.filter((t) => t.amount > 0).map((t) => t.amount));
  const totalOut = sum(filtered.filter((t) => t.amount < 0).map((t) => t.amount));

  const onCategory = (tx: Transaction, categoryId: string) => {
    setCategoryFor([tx.id], categoryId);
    setPending({ tx, categoryId, pattern: suggestPattern(tx.description) });
  };

  const onBusiness = (tx: Transaction) => {
    const on = !hasTag(tx, BUSINESS_TAG);
    setTag([tx.id], BUSINESS_TAG, on);
    setPending(on ? { tx, tag: BUSINESS_TAG, pattern: suggestPattern(tx.description) } : null);
  };

  const probe = (t: Transaction) => !!pending && ruleMatches({ id: 'x', pattern: pending.pattern, matchType: 'contains', categoryId: '' }, t.description, t.amount);
  const similarCount = !pending ? 0 : pending.tag
    ? data.transactions.filter((t) => t.id !== pending.tx.id && !hasTag(t, pending.tag!) && probe(t)).length
    : data.transactions.filter((t) => t.id !== pending.tx.id && !t.manual && t.categoryId !== pending.categoryId && probe(t)).length;

  const header = (key: SortKey, label: string, cls = '') => (
    <th className={`sortable ${cls}`} onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : true }))}>
      {label} {sort.key === key ? (sort.desc ? '↓' : '↑') : ''}
    </th>
  );

  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const shown = filtered.slice(0, limit);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Transactions</h1>
          <p className="subtitle">
            {filtered.length} shown · in <b className="pos">{fmt.money(totalIn)}</b> · out <b>{fmt.money(-totalOut)}</b>
          </p>
        </div>
      </div>
      <div className="card row">
        <input type="search" placeholder="Search text, merchant or amount…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 220px' }} />
        <CategorySelect value={category} onChange={setCategory} includeAll="All categories" />
        <select value={direction} onChange={(e) => setDirection(e.target.value as '' | 'in' | 'out')}>
          <option value="">In & out</option>
          <option value="out">Money out</option>
          <option value="in">Money in</option>
        </select>
        {accounts.length > 1 && (
          <select value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value="">All accounts</option>
            {accounts.map((a) => <option key={a}>{a}</option>)}
          </select>
        )}
        <label className="row small muted">From <input type="month" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="row small muted">To <input type="month" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <select value={business} onChange={(e) => setBusiness(e.target.value as '' | 'yes' | 'no')} aria-label="Enskild firma">
          <option value="">Private & firma</option>
          <option value="yes">🏢 Firma only</option>
          <option value="no">Private only</option>
        </select>
        {(q || category || from || to || direction || account || business) && (
          <button className="btn small" onClick={() => { setQ(''); setCategory(''); setFrom(''); setTo(''); setDirection(''); setAccount(''); setBusiness(''); location.hash = '#/transactions'; }}>Clear</button>
        )}
        <button className="btn small" onClick={() => setCategory(UNCATEGORIZED)}>Show uncategorized</button>
      </div>

      {selected.size > 0 && (
        <div className="card row">
          <b>{selected.size} selected</b>
          <span className="muted">Set category:</span>
          <CategorySelect value="" includeAll="Choose…" onChange={(c) => { if (c) { setCategoryFor([...selected], c); setSelected(new Set()); } }} />
          <button className="btn small" onClick={() => { setTag([...selected], BUSINESS_TAG, true); setSelected(new Set()); }}>🏢 Tag as firma</button>
          <button className="btn small" onClick={() => { setTag([...selected], BUSINESS_TAG, false); setSelected(new Set()); }}>Remove firma tag</button>
          <button className="btn small" onClick={() => setSelected(new Set())}>Deselect</button>
        </div>
      )}

      <div className="table-wrap" style={{ maxHeight: '70vh' }}>
        <table>
          <thead>
            <tr>
              <th style={{ width: 28 }}>
                <input type="checkbox" aria-label="Select all shown" checked={shown.length > 0 && shown.every((t) => selected.has(t.id))}
                  onChange={(e) => setSelected(e.target.checked ? new Set(shown.map((t) => t.id)) : new Set())} />
              </th>
              {header('date', 'Date')}
              {header('description', 'Description')}
              <th>Category</th>
              <th title="Enskild firma">Firma</th>
              {header('amount', 'Amount', 'num')}
            </tr>
          </thead>
          <tbody>
            {shown.map((t) => (
              <tr key={t.id}>
                <td><input type="checkbox" checked={selected.has(t.id)} onChange={() => toggle(t.id)} aria-label="Select" /></td>
                <td className="num" style={{ textAlign: 'left' }}>{t.date}</td>
                <td>
                  <div>{t.description}</div>
                  <div className="small muted row" style={{ gap: 6 }}>
                    {accounts.length > 1 && <span>{t.account}</span>}
                    <input
                      type="text"
                      className="small"
                      placeholder="add note"
                      defaultValue={t.note ?? ''}
                      onBlur={(e) => e.target.value !== (t.note ?? '') && updateTransaction(t.id, { note: e.target.value || undefined })}
                      style={{ border: 0, background: 'transparent', padding: 0, fontSize: 12, width: 200 }}
                    />
                  </div>
                </td>
                <td>
                  <CategorySelect value={t.categoryId} onChange={(c) => onCategory(t, c)} />
                  {t.manual && <span className="badge" title="Set by hand – rules won't change it" style={{ marginLeft: 6 }}>manual</span>}
                </td>
                <td>
                  <button
                    className={`tag-toggle ${hasTag(t, BUSINESS_TAG) ? 'on' : ''}`}
                    onClick={() => onBusiness(t)}
                    aria-pressed={hasTag(t, BUSINESS_TAG)}
                    title={hasTag(t, BUSINESS_TAG) ? 'Firma — click to make private' : 'Tag as enskild firma'}
                  >🏢 {hasTag(t, BUSINESS_TAG) ? 'Firma' : ''}</button>
                </td>
                <td className={`num ${t.amount > 0 ? 'pos' : ''}`}>{fmt.money2(t.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length > limit && (
          <div style={{ padding: 12, textAlign: 'center' }}>
            <button className="btn" onClick={() => setLimit((l) => l + 500)}>Show more ({filtered.length - limit} left)</button>
          </div>
        )}
        {!filtered.length && <div className="empty muted">No transactions match.</div>}
      </div>

      {pending && (
        <div className="toast" role="status">
          <span>{pending.tag ? <>Tagged as 🏢 firma. Always tag descriptions containing</> : <>Categorized as <CategoryChip id={pending.categoryId!} />. Remember for descriptions containing</>}</span>
          <input type="text" value={pending.pattern} onChange={(e) => setPending({ ...pending, pattern: e.target.value })} style={{ width: 170, color: 'var(--text)' }} />
          <span>?{similarCount > 0 && ` (${similarCount} more match)`}</span>
          <button className="btn primary small" onClick={() => {
            addRule(pending.tag
              ? { pattern: pending.pattern, matchType: 'contains', categoryId: '', tag: pending.tag, direction: pending.tx.amount < 0 ? 'out' : 'in' }
              : { pattern: pending.pattern, matchType: 'contains', categoryId: pending.categoryId! }, true);
            setPending(null);
          }}>Create rule</button>
          <button className="btn small" onClick={() => setPending(null)}>Just this one</button>
        </div>
      )}
    </div>
  );
}
