import { useMemo, useRef, useState } from 'react';
import { applyMapping, guessMapping, mergeTransactions, parseCsv, type ColumnMapping, type ParsedFile } from '../lib/importer';
import { generateDemoCsv } from '../lib/demo';
import { useStore } from '../lib/store';
import { go } from '../components/ui';
import { uid } from '../lib/util';

function decode(buf: ArrayBuffer): string {
  // Swedish banks sometimes export in Windows-1252/ISO-8859-1; fall back if UTF-8 has replacement chars.
  const utf8 = new TextDecoder('utf-8').decode(buf);
  if (!utf8.includes('�')) return utf8;
  return new TextDecoder('windows-1252').decode(buf);
}

export function Import() {
  const { data, fmt, addImport, removeImport } = useStore();
  const [file, setFile] = useState<{ name: string; parsed: ParsedFile } | null>(null);
  const [map, setMap] = useState<ColumnMapping | null>(null);
  const [account, setAccount] = useState('Main account');
  const [drag, setDrag] = useState(false);
  const [message, setMessage] = useState<{ tone: string; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = (name: string, text: string) => {
    try {
      const parsed = parseCsv(text);
      if (!parsed.rows.length) throw new Error('No rows with dates found. Is this a CSV export of transactions?');
      setFile({ name, parsed });
      setMap(guessMapping(parsed));
      setMessage(null);
    } catch (e) {
      setMessage({ tone: 'critical', text: (e as Error).message });
    }
  };
  const onFiles = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    if (/\.xlsx?$/i.test(f.name)) {
      setMessage({ tone: 'warning', text: 'Excel files aren’t supported directly — open it in Excel/Numbers/Google Sheets and save as CSV.' });
      return;
    }
    load(f.name, decode(await f.arrayBuffer()));
  };

  const result = useMemo(() => (file && map ? applyMapping(file.parsed, map) : null), [file, map]);
  const preview = useMemo(() => {
    if (!result) return null;
    return mergeTransactions(data.transactions, result.txs, { account, importId: 'preview', rules: data.rules });
  }, [result, data.transactions, data.rules, account]);

  const doImport = () => {
    if (!file || !result) return;
    const importId = uid('i_');
    const { added, skipped } = mergeTransactions(data.transactions, result.txs, { account, importId, rules: data.rules });
    addImport({ id: importId, fileName: file.name, account, importedAt: new Date().toISOString(), added: added.length, skipped }, added);
    const unc = added.filter((t) => t.categoryId === 'uncategorized').length;
    setMessage({ tone: 'good', text: `Imported ${added.length} transactions${skipped ? `, skipped ${skipped} already imported` : ''}. ${unc} need a category.` });
    setFile(null);
    setMap(null);
  };

  const col = (key: keyof ColumnMapping, label: string, optional = false) => (
    <label className="field">
      {label}
      <select value={map![key] as number} onChange={(e) => setMap({ ...map!, [key]: Number(e.target.value) })}>
        {optional && <option value={-1}>— none —</option>}
        {file!.parsed.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
      </select>
    </label>
  );

  const sampleAmounts = result?.txs.slice(0, 200) ?? [];
  const mostlyPositive = sampleAmounts.length > 10 && sampleAmounts.filter((t) => t.amount > 0).length / sampleAmounts.length > 0.8;

  return (
    <div className="stack">
      <div>
        <h1>Import</h1>
        <p className="subtitle">Export transactions from your internet bank as CSV (in Swedish banks look for "Exportera" / "Ladda ner" → CSV/Excel-format) and drop the file here. Overlapping files are fine — duplicates are skipped.</p>
      </div>

      {message && <div className={`notice ${message.tone}`}>{message.text} {message.tone === 'good' && <><a href="#/transactions">Fix categories →</a> · <a href="#/ask?tab=checkin">Monthly check-in →</a></>}</div>}

      {!file && (
        <>
          <div
            className={`dropzone ${drag ? 'drag' : ''}`}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); onFiles(e.dataTransfer.files); }}
          >
            <div style={{ fontSize: 32 }}>📄</div>
            <b>Drop your bank statement CSV here</b>
            <div className="muted small">or click to choose a file · processed only in your browser</div>
            <input ref={inputRef} type="file" accept=".csv,.txt,.tsv,text/csv" hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
          </div>
          <div className="row">
            <span className="muted small">Just want to look around?</span>
            <button className="btn small" onClick={() => { setAccount('Demo account'); load('demo.csv', generateDemoCsv()); }}>Load demo data</button>
          </div>
        </>
      )}

      {file && map && result && (
        <>
          <div className="card stack" style={{ gap: 12 }}>
            <div className="row"><h2 style={{ margin: 0 }}>{file.name}</h2><span className="muted small">{file.parsed.rows.length} rows · delimiter "{file.parsed.delimiter === '\t' ? 'tab' : file.parsed.delimiter}"</span></div>
            <p className="muted small" style={{ margin: 0 }}>Columns were detected automatically — check them against the preview below.</p>
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>
              <label className="field">Account name<input type="text" value={account} onChange={(e) => setAccount(e.target.value)} /></label>
              {col('date', 'Date')}
              {col('description', 'Description')}
              <label className="field">
                Extra text (optional)
                <select value={map.extraDescription[0] ?? -1} onChange={(e) => setMap({ ...map, extraDescription: Number(e.target.value) >= 0 ? [Number(e.target.value)] : [] })}>
                  <option value={-1}>— none —</option>
                  {file.parsed.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                </select>
              </label>
              {col('amount', 'Amount (signed)', true)}
              {map.amount < 0 && col('inflow', 'Money in column', true)}
              {map.amount < 0 && col('outflow', 'Money out column', true)}
              {col('balance', 'Balance (optional)', true)}
              <label className="field">
                Date format
                <select value={map.dateFormat} onChange={(e) => setMap({ ...map, dateFormat: e.target.value as ColumnMapping['dateFormat'] })}>
                  <option value="YMD">2024-01-31</option>
                  <option value="DMY">31.01.2024 / 31/01/2024</option>
                  <option value="MDY">01/31/2024</option>
                </select>
              </label>
              <label className="row small" style={{ alignSelf: 'flex-end' }}>
                <input type="checkbox" checked={map.invertSign} onChange={(e) => setMap({ ...map, invertSign: e.target.checked })} /> Flip +/- (spending shows as positive)
              </label>
            </div>
            {mostlyPositive && !map.invertSign && <div className="notice warning small">Almost all amounts are positive — if this is a card statement where purchases are positive, tick "Flip +/-".</div>}
            {result.errors.length > 0 && (
              <details className="notice warning small">
                <summary>{result.errors.length} rows could not be read and will be skipped</summary>
                {result.errors.slice(0, 10).map((e) => <div key={e.row}>Row {e.row}: {e.reason}</div>)}
              </details>
            )}
            <div className="row">
              <b>{preview?.added.length ?? 0} new transactions</b>
              {!!preview?.skipped && <span className="muted">· {preview.skipped} already imported (skipped)</span>}
              <span className="spacer" />
              <button className="btn" onClick={() => { setFile(null); setMap(null); }}>Cancel</button>
              <button className="btn primary" onClick={doImport} disabled={!preview?.added.length || !account.trim()}>Import {preview?.added.length ?? 0}</button>
            </div>
          </div>
          <div className="table-wrap" style={{ maxHeight: 420 }}>
            <table>
              <thead><tr><th>Date</th><th>Description</th><th>Guessed category</th><th className="num">Amount</th><th className="num">Balance</th></tr></thead>
              <tbody>
                {(preview?.added ?? []).slice(0, 30).map((t) => (
                  <tr key={t.id}>
                    <td>{t.date}</td>
                    <td>{t.description}</td>
                    <td>{data.categories.find((c) => c.id === t.categoryId)?.name}</td>
                    <td className={`num ${t.amount > 0 ? 'pos' : ''}`}>{fmt.money2(t.amount)}</td>
                    <td className="num muted">{t.balance !== undefined ? fmt.money2(t.balance) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {data.imports.length > 0 && (
        <div className="card">
          <h2>Import history</h2>
          <table>
            <thead><tr><th>File</th><th>Account</th><th>Imported</th><th className="num">Added</th><th></th></tr></thead>
            <tbody>
              {[...data.imports].reverse().map((i) => (
                <tr key={i.id}>
                  <td>{i.fileName}</td>
                  <td>{i.account}</td>
                  <td>{new Date(i.importedAt).toLocaleString()}</td>
                  <td className="num">{i.added}</td>
                  <td className="num"><button className="btn small danger" onClick={() => confirm(`Remove the ${i.added} transactions from ${i.fileName}?`) && removeImport(i.id)}>Undo import</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="small muted" style={{ marginBottom: 0 }}>Next: <a href="#/transactions?category=uncategorized" onClick={() => go('transactions', { category: 'uncategorized' })}>categorize what wasn't recognized</a>.</p>
        </div>
      )}
    </div>
  );
}
