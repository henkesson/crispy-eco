import { useMemo, useState } from 'react';
import { CopyNotice, copyAndOpenClaude, PasteActions, useClaudeUrl, CLAUDE_NEW, type CopyStatus } from '../../components/Claude';
import { buildCheckIn, firstMonthOf, lastCompleteMonth, profileFilled } from '../../lib/advisor';
import { latestMonth } from '../../lib/analytics';
import { UNCATEGORIZED } from '../../lib/defaults';
import { today, useStore } from '../../lib/store';
import { monthKey, monthRange } from '../../lib/util';

export function CheckIn({ goTab }: { goTab: (t: string) => void }) {
  const { data, fmt, recordCheckIn } = useStore();
  const url = useClaudeUrl();
  const complete = lastCompleteMonth(data);
  const last = latestMonth(data.transactions);
  const months = useMemo(() => monthRange(firstMonthOf(data), last).reverse(), [data, last]);
  const [month, setMonth] = useState(complete || last);
  const [note, setNote] = useState('');
  const [includeLargest, setIncludeLargest] = useState(true);
  const [status, setStatus] = useState<CopyStatus>('');
  const text = useMemo(() => buildCheckIn(data, fmt, { month, note, includeLargest }), [data, fmt, month, note, includeLargest]);
  const unc = data.transactions.filter((t) => monthKey(t.date) === month && t.categoryId === UNCATEGORIZED).length;
  const done = (data.checkins ?? []).find((c) => c.month === month);
  const filled = profileFilled(data.profile);
  const openActions = (data.actions ?? []).filter((a) => a.status === 'open').length;

  const go = async () => {
    setStatus(await copyAndOpenClaude(text, url));
    recordCheckIn({ month, date: today() });
  };

  return (
    <div className="stack">
      <div className="card stack" style={{ gap: 12 }}>
        <div className="row">
          <h2 style={{ margin: 0 }}>Review a month with Claude</h2>
          <span className="spacer" />
          <label className="row small">Month
            <select value={month} onChange={(e) => { setMonth(e.target.value); setStatus(''); }}>
              {months.map((m) => <option key={m} value={m}>{fmt.monthLong(m)}{m === last && m !== complete ? ' (not finished yet)' : ''}</option>)}
            </select>
          </label>
        </div>
        <ol className="checklist">
          <li className="ok">Import this month's bank statement <a href="#/import">Import →</a></li>
          <li className={unc ? 'todo' : 'ok'}>
            {unc ? <>Give the last <b>{unc}</b> uncategorized transaction{unc > 1 ? 's' : ''} in this month a category <a href="#/transactions">Transactions →</a></> : 'Every transaction this month has a category'}
          </li>
          <li className={filled >= 4 ? 'ok' : 'todo'}>
            {filled >= 4 ? <>Your profile is filled in ({filled} of 10)</> : <>Fill in <a href="#/ask?tab=profile" onClick={(e) => { e.preventDefault(); goTab('profile'); }}>your profile</a> ({filled} of 10). Claude gives much better advice when it knows your situation and goals</>}
          </li>
          <li className={url !== CLAUDE_NEW ? 'ok' : 'todo'}>
            {url !== CLAUDE_NEW ? 'Claude opens in your Crispy Eco project' : <><a href="#/ask?tab=setup" onClick={(e) => { e.preventDefault(); goTab('setup'); }}>Set up a Claude project</a> (once, 5 minutes) so Claude keeps the context between months</>}
          </li>
        </ol>
        <label className="field">
          Anything that happened this month? (optional)
          <textarea rows={2} value={note} onChange={(e) => { setNote(e.target.value); setStatus(''); }} placeholder="e.g. Car repair 6 000 kr, started a new job, bought Christmas presents" />
        </label>
        <label className="row small"><input type="checkbox" checked={includeLargest} onChange={(e) => { setIncludeLargest(e.target.checked); setStatus(''); }} /> Include the 10 largest expenses of the month</label>
        <div className="row">
          <button className="btn primary" onClick={go}>Copy check-in & open Claude</button>
          <span className="muted small">
            {openActions ? `Includes your ${openActions} open action${openActions > 1 ? 's' : ''} with progress. ` : ''}
            {done ? `Last copied ${done.date}.` : ''}
          </span>
        </div>
        <CopyNotice status={status} project={url !== CLAUDE_NEW} />
        <details>
          <summary className="small muted">Preview what gets copied ({(new Blob([text]).size / 1024).toFixed(0)} KB)</summary>
          <textarea readOnly value={text} rows={18} className="mono" onFocus={(e) => e.target.select()} aria-label="Check-in preview" />
        </details>
      </div>

      <div className="card">
        <PasteActions />
      </div>
    </div>
  );
}
