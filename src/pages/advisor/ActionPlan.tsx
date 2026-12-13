import { useMemo, useState } from 'react';
import { PasteActions } from '../../components/Claude';
import { CategorySelect } from '../../components/ui';
import { trackAction } from '../../lib/advisor';
import { catMap, detectRecurring } from '../../lib/analytics';
import { useStore } from '../../lib/store';
import type { Action, ActionTrack } from '../../lib/types';

type TrackKind = '' | ActionTrack['kind'];

/** Choose what the app should watch for an action. */
function TrackPicker({ value, onChange }: { value?: ActionTrack; onChange: (t?: ActionTrack) => void }) {
  const { data, fmt } = useStore();
  const recurring = useMemo(() => detectRecurring(data.transactions, catMap(data.categories)).filter((r) => r.active).sort((a, b) => b.yearlyCost - a.yearlyCost), [data.transactions, data.categories]);
  const [kind, setKind] = useState<TrackKind>(value?.kind ?? '');
  const [categoryId, setCategoryId] = useState(value?.kind === 'category-cap' ? value.categoryId : 'groceries');
  const [monthly, setMonthly] = useState(value?.kind === 'category-cap' ? String(value.monthly) : '');
  const [merchant, setMerchant] = useState(value?.kind === 'stop-merchant' ? value.merchant : recurring[0]?.merchant ?? '');

  const emit = (k: TrackKind, c = categoryId, m = monthly, mer = merchant) => {
    if (k === 'category-cap' && Number(m) > 0) onChange({ kind: k, categoryId: c, monthly: Number(m) });
    else if (k === 'stop-merchant' && mer) onChange({ kind: k, merchant: mer });
    else onChange(undefined);
  };

  return (
    <div className="row small">
      <select value={kind} onChange={(e) => { const k = e.target.value as TrackKind; setKind(k); emit(k); }} aria-label="Follow up automatically">
        <option value="">Don't track automatically</option>
        <option value="category-cap">Track: spend less on a category</option>
        <option value="stop-merchant">Track: stop a recurring payment</option>
      </select>
      {kind === 'category-cap' && (
        <>
          <CategorySelect value={categoryId} onChange={(c) => { setCategoryId(c); emit(kind, c); }} />
          <span>under</span>
          <input type="number" min={1} style={{ width: 100 }} value={monthly} placeholder="kr" onChange={(e) => { setMonthly(e.target.value); emit(kind, categoryId, e.target.value); }} aria-label="Monthly target" />
          <span>per month</span>
        </>
      )}
      {kind === 'stop-merchant' && (
        recurring.length ? (
          <select value={merchant} onChange={(e) => { setMerchant(e.target.value); emit(kind, categoryId, monthly, e.target.value); }} aria-label="Payment to stop">
            {recurring.map((r) => <option key={r.merchant} value={r.merchant}>{r.merchant} ({fmt.money(r.averageAmount)} {r.cadence})</option>)}
          </select>
        ) : <span className="muted">No recurring payments found.</span>
      )}
    </div>
  );
}

function ActionRow({ a }: { a: Action }) {
  const { data, fmt, updateAction, deleteAction } = useStore();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ActionTrack | undefined>(a.track);
  const tr = trackAction(a, data, fmt);
  const open = a.status === 'open';
  return (
    <div className="action-row">
      <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
        <span aria-hidden style={{ fontSize: 18, lineHeight: '22px' }}>{open ? '☐' : a.status === 'done' ? '✅' : '✖️'}</span>
        <div style={{ flex: 1 }}>
          <div style={{ textDecoration: a.status === 'dropped' ? 'line-through' : undefined }}>{a.text}</div>
          <div className="muted small">
            Added {a.createdAt}{a.closedAt ? ` · ${a.status === 'done' ? 'done' : 'dropped'} ${a.closedAt}` : ''}
          </div>
          {tr && <div className={`badge ${tr.tone === 'info' ? '' : tr.tone}`} style={{ whiteSpace: 'normal', marginTop: 4 }}>{tr.text}</div>}
        </div>
        <div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
          {open ? (
            <>
              <button className="btn small" onClick={() => setEditing(!editing)}>{a.track ? 'Tracking…' : 'Track…'}</button>
              <button className="btn small" onClick={() => updateAction(a.id, { status: 'done' })}>Done</button>
              <button className="btn small" onClick={() => updateAction(a.id, { status: 'dropped' })} title="Decided not to do it">Drop</button>
            </>
          ) : <button className="btn small" onClick={() => updateAction(a.id, { status: 'open' })}>Reopen</button>}
          <button className="btn small danger" onClick={() => confirm(`Delete "${a.text}"?`) && deleteAction(a.id)} aria-label="Delete">×</button>
        </div>
      </div>
      {editing && (
        <div className="row" style={{ marginTop: 8, marginLeft: 28 }}>
          <TrackPicker value={a.track} onChange={setDraft} />
          <button className="btn small primary" onClick={() => { updateAction(a.id, { track: draft }); setEditing(false); }}>Save</button>
        </div>
      )}
    </div>
  );
}

export function ActionPlan() {
  const { data, addActions } = useStore();
  const [text, setText] = useState('');
  const [track, setTrack] = useState<ActionTrack | undefined>();
  const [pickerKey, setPickerKey] = useState(0);
  const actions = data.actions ?? [];
  const open = actions.filter((a) => a.status === 'open').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const closed = actions.filter((a) => a.status !== 'open').sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''));

  return (
    <div className="stack">
      <div className="card stack" style={{ gap: 12 }}>
        <h2 style={{ margin: 0 }}>To do {open.length > 0 && <span className="badge">{open.length}</span>}</h2>
        {open.length ? open.map((a) => <ActionRow key={a.id} a={a} />) : (
          <p className="muted" style={{ margin: 0 }}>Nothing yet. Add what you decide to do after talking with Claude, or paste Claude's checklist below. Each month's check-in includes this list, so Claude can follow up.</p>
        )}
        <form className="stack" style={{ gap: 8, borderTop: '1px solid var(--border)', paddingTop: 12 }} onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          addActions([text.trim()], track);
          setText(''); setTrack(undefined); setPickerKey((k) => k + 1);
        }}>
          <div className="row">
            <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Cancel Viaplay, or keep restaurants under 1 500 kr a month" style={{ flex: 1, minWidth: 260 }} aria-label="New action" />
            <button className="btn primary" type="submit" disabled={!text.trim()}>Add</button>
          </div>
          <TrackPicker key={pickerKey} onChange={setTrack} />
          <p className="muted small" style={{ margin: 0 }}>Tracking lets the app check your transactions each month: whether you stayed under a spending target, or whether a payment really stopped.</p>
        </form>
      </div>

      <div className="card"><PasteActions onPlanPage /></div>

      {closed.length > 0 && (
        <details className="card">
          <summary><b>Finished</b> <span className="badge">{closed.length}</span></summary>
          <div className="stack" style={{ gap: 12, marginTop: 12 }}>{closed.map((a) => <ActionRow key={a.id} a={a} />)}</div>
        </details>
      )}
    </div>
  );
}
