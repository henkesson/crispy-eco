import { useEffect, useState } from 'react';
import { dataFolder, isNative, saveTextFile, showDataFolder } from '../lib/platform';
import { appVersion, checkForUpdate, type AvailableUpdate } from '../lib/updates';
import { CategorySelect } from '../components/ui';
import { normalizeData, useStore } from '../lib/store';
import type { Category, CategoryKind } from '../lib/types';
import { UNCATEGORIZED } from '../lib/defaults';
import { uid } from '../lib/util';

const CURRENCIES = ['SEK', 'EUR', 'NOK', 'DKK', 'USD', 'GBP'];
const LOCALES = [['sv-SE', 'Svenska'], ['en-GB', 'English (UK)'], ['en-US', 'English (US)'], ['nb-NO', 'Norsk'], ['da-DK', 'Dansk'], ['de-DE', 'Deutsch']];

export function Settings() {
  const store = useStore();
  const { data } = store;
  const [ruleFilter, setRuleFilter] = useState('');
  const [newRule, setNewRule] = useState({ pattern: '', categoryId: 'groceries', matchType: 'contains' as 'contains' | 'regex' });
  const [newCat, setNewCat] = useState<{ name: string; kind: CategoryKind; color: string }>({ name: '', kind: 'expense', color: '#257de0' });
  const [msg, setMsg] = useState('');
  const [folder, setFolder] = useState<string | null>(null);
  useEffect(() => { dataFolder().then(setFolder).catch(() => setFolder(null)); }, []);
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => { appVersion().then(setVersion).catch(() => setVersion(null)); }, []);
  const [updateMsg, setUpdateMsg] = useState('');
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const checkUpdates = async () => {
    setUpdateMsg('Checking…');
    try {
      const u = await checkForUpdate();
      setUpdate(u);
      setUpdateMsg(u ? `Version ${u.version} is available.` : 'You have the latest version.');
    } catch (e) {
      setUpdateMsg(`Couldn't check for updates (${e}). Are you online?`);
    }
  };
  const counts = new Map<string, number>();
  for (const t of data.transactions) counts.set(t.categoryId, (counts.get(t.categoryId) ?? 0) + 1);

  const exportBackup = () => {
    saveTextFile(`crispy-eco-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 1), 'json')
      .then((ok) => ok && setMsg('Backup saved.'));
  };
  const exportCsv = () => {
    const name = (id: string) => data.categories.find((c) => c.id === id)?.name ?? id;
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const lines = ['date;account;description;category;amount;note;firma', ...[...data.transactions].sort((a, b) => a.date.localeCompare(b.date)).map((t) =>
      [t.date, esc(t.account), esc(t.description), esc(name(t.categoryId)), t.amount.toFixed(2).replace('.', ','), esc(t.note ?? ''), t.tags?.includes('business') ? 'ja' : ''].join(';'))];
    saveTextFile(`crispy-eco-transactions-${new Date().toISOString().slice(0, 10)}.csv`, '\uFEFF' + lines.join('\n'), 'csv');
  };
  const importBackup = async (f: File | undefined) => {
    if (!f) return;
    try {
      const d = normalizeData(JSON.parse(await f.text()));
      if (confirm(`Replace all current data with this backup (${d.transactions.length} transactions)?`)) {
        store.replaceAll(d);
        setMsg('Backup restored.');
      }
    } catch (e) {
      setMsg('Could not read backup: ' + (e as Error).message);
    }
  };

  const rules = data.rules.filter((r) => !ruleFilter || r.pattern.includes(ruleFilter.toLowerCase()) || r.categoryId.includes(ruleFilter.toLowerCase()));
  const userRules = rules.filter((r) => !r.id.startsWith('seed-'));
  const seedRules = rules.filter((r) => r.id.startsWith('seed-'));

  const ruleRow = (r: (typeof rules)[number]) => (
    <tr key={r.id}>
      <td><input type="text" defaultValue={r.pattern} onBlur={(e) => e.target.value !== r.pattern && store.updateRule(r.id, { pattern: e.target.value })} /></td>
      <td>
        <select value={r.matchType} onChange={(e) => store.updateRule(r.id, { matchType: e.target.value as 'contains' | 'regex' })}>
          <option value="contains">contains word</option>
          <option value="regex">regex</option>
        </select>
      </td>
      <td>
        <select value={r.direction ?? ''} onChange={(e) => store.updateRule(r.id, { direction: (e.target.value || undefined) as 'in' | 'out' | undefined })}>
          <option value="">in & out</option><option value="out">money out</option><option value="in">money in</option>
        </select>
      </td>
      <td>{r.tag ? <span className="tag-toggle on">🏢 Tag as firma</span> : <CategorySelect value={r.categoryId} onChange={(c) => store.updateRule(r.id, { categoryId: c })} />}</td>
      <td className="num"><button className="btn small danger" onClick={() => store.deleteRule(r.id)}>✕</button></td>
    </tr>
  );

  return (
    <div className="stack">
      <div>
        <h1>Settings</h1>
        <p className="subtitle">Categories, auto-categorization rules, currency and backups.</p>
      </div>
      {msg && <div className="notice">{msg}</div>}

      <div className="card row">
        <label className="field">Currency
          <select value={data.settings.currency} onChange={(e) => store.setSettings({ currency: e.target.value })}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="field">Number & date format
          <select value={data.settings.locale} onChange={(e) => store.setSettings({ locale: e.target.value })}>
            {LOCALES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>

      {isNative && (
        <div className="card row">
          <div>
            <h2 style={{ margin: 0 }}>Crispy Eco {version ?? ''}</h2>
            <div className="muted small">Checks for updates automatically when it starts.</div>
          </div>
          <span className="spacer" />
          {updateMsg && <span className="small">{updateMsg}</span>}
          {update
            ? <button className="btn primary" onClick={() => { setUpdateMsg('Downloading…'); update.install((p) => setUpdateMsg(p === null ? 'Downloading…' : `Downloading… ${p}%`)).catch((e) => setUpdateMsg(`Update failed: ${e}`)); }}>Install and restart</button>
            : <button className="btn" onClick={checkUpdates}>Check for updates</button>}
        </div>
      )}

      <div className="card">
        <h2>Backup & privacy</h2>
        {isNative ? (
          <p className="muted small">
            Your data is saved as a file on this Mac{folder && <> in <code>{folder}</code></>}, with a daily snapshot of the last 14 days in its "snapshots" folder. Time Machine backs it up too.{' '}
            <button className="btn small" onClick={() => showDataFolder()}>Show in Finder</button>
          </p>
        ) : (
          <p className="muted small">Your data lives only in this browser (IndexedDB). Clearing site data or switching browser/computer loses it — export a backup now and then, and keep it somewhere private (it contains your full transaction history).</p>
        )}
        <div className="row">
          <button className="btn" onClick={exportBackup}>Download backup (.json)</button>
          <label className="btn">Restore backup…<input type="file" accept=".json,application/json" hidden onChange={(e) => importBackup(e.target.files?.[0])} /></label>
          <button className="btn" onClick={exportCsv}>Export transactions (.csv)</button>
          <span className="spacer" />
          <button className="btn danger" onClick={() => confirm('Delete ALL data from this browser? This cannot be undone.') && store.resetAll()}>Delete all data</button>
        </div>
      </div>

      <div className="card">
        <h2>Categories</h2>
        <p className="muted small">"Transfer" categories (moving money between your own accounts, savings, investments) don't count as income or spending.</p>
        <table>
          <thead><tr><th>Name</th><th>Type</th><th>Colour</th><th className="num">Transactions</th><th></th></tr></thead>
          <tbody>
            {data.categories.map((c: Category) => (
              <tr key={c.id}>
                <td><input type="text" defaultValue={c.name} onBlur={(e) => e.target.value && store.upsertCategory({ ...c, name: e.target.value })} /></td>
                <td>
                  <select value={c.kind} onChange={(e) => store.upsertCategory({ ...c, kind: e.target.value as CategoryKind })} disabled={c.id === UNCATEGORIZED}>
                    <option value="expense">Expense</option><option value="income">Income</option><option value="transfer">Transfer</option>
                  </select>
                </td>
                <td><input type="color" value={c.color} onChange={(e) => store.upsertCategory({ ...c, color: e.target.value })} /></td>
                <td className="num">{counts.get(c.id) ?? 0}</td>
                <td className="num">{c.id !== UNCATEGORIZED && <button className="btn small danger" onClick={() => confirm(`Delete "${c.name}"? Its transactions become uncategorized.`) && store.deleteCategory(c.id)}>Delete</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <form className="row" style={{ marginTop: 12 }} onSubmit={(e) => {
          e.preventDefault();
          if (!newCat.name.trim()) return;
          store.upsertCategory({ id: uid('c_'), ...newCat, name: newCat.name.trim() });
          setNewCat({ ...newCat, name: '' });
        }}>
          <input type="text" placeholder="New category" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} />
          <select value={newCat.kind} onChange={(e) => setNewCat({ ...newCat, kind: e.target.value as CategoryKind })}>
            <option value="expense">Expense</option><option value="income">Income</option><option value="transfer">Transfer</option>
          </select>
          <input type="color" value={newCat.color} onChange={(e) => setNewCat({ ...newCat, color: e.target.value })} />
          <button className="btn" type="submit">Add category</button>
        </form>
      </div>

      <div className="card">
        <div className="row" style={{ marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Rules</h2>
          <span className="spacer" />
          <input type="search" placeholder="Filter rules" value={ruleFilter} onChange={(e) => setRuleFilter(e.target.value)} />
          <button className="btn" onClick={() => setMsg(`Re-applied rules: ${store.reapplyRules()} transactions changed category (hand-picked ones are kept).`)}>Re-apply rules to all</button>
        </div>
        <p className="muted small">A transaction gets the category of the first matching rule. Your own rules win over the built-in ones, and more specific (longer) patterns win over shorter ones.</p>
        <form className="row" style={{ marginBottom: 12 }} onSubmit={(e) => {
          e.preventDefault();
          if (!newRule.pattern.trim()) return;
          store.addRule({ ...newRule, pattern: newRule.pattern.trim().toLowerCase() }, true);
          setNewRule({ ...newRule, pattern: '' });
        }}>
          <input type="text" placeholder='Description contains… e.g. "netflix"' value={newRule.pattern} onChange={(e) => setNewRule({ ...newRule, pattern: e.target.value })} style={{ flex: '1 1 200px' }} />
          <span className="muted">→</span>
          <CategorySelect value={newRule.categoryId} onChange={(c) => setNewRule({ ...newRule, categoryId: c })} />
          <button className="btn primary" type="submit">Add rule & apply</button>
        </form>
        <h3 className="small muted">Your rules ({userRules.length})</h3>
        <table><tbody>{userRules.map(ruleRow)}</tbody></table>
        <details style={{ marginTop: 12 }}>
          <summary className="muted">Built-in rules ({seedRules.length})</summary>
          <table><tbody>{seedRules.map(ruleRow)}</tbody></table>
        </details>
      </div>
    </div>
  );
}
