import { useMemo, useState } from 'react';
import { ProgressBar } from '../components/ui';
import { catMap, latestMonth, monthlySummaries, totals } from '../lib/analytics';
import { useStore } from '../lib/store';
import type { Goal } from '../lib/types';
import { addMonths, uid } from '../lib/util';

function monthsUntil(deadline: string): number {
  const now = new Date();
  const d = new Date(deadline);
  return Math.max(1, (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth());
}

export function Goals() {
  const { data, fmt, upsertGoal, deleteGoal } = useStore();
  const cats = useMemo(() => catMap(data.categories), [data.categories]);
  const last = latestMonth(data.transactions);
  const avgNet = useMemo(() => {
    if (!data.transactions.length) return 0;
    const t = totals(monthlySummaries(data.transactions, cats, addMonths(last, -12), addMonths(last, -1)));
    return t.net / Math.max(1, t.months);
  }, [data.transactions, cats, last]);
  const [draft, setDraft] = useState<Goal>({ id: '', name: '', target: 0, saved: 0 });

  return (
    <div className="stack">
      <div>
        <h1>Savings goals</h1>
        <p className="subtitle">
          Something to save towards — a buffer, a trip, a down payment.
          {avgNet !== 0 && <> On average you've had <b>{fmt.money(avgNet)}</b> left over per month over the last year.</>}
        </p>
      </div>
      {data.goals.map((g) => {
        const remaining = Math.max(0, g.target - g.saved);
        const perMonth = g.deadline ? remaining / monthsUntil(g.deadline) : 0;
        const etaMonths = avgNet > 0 ? Math.ceil(remaining / avgNet) : Infinity;
        return (
          <div key={g.id} className="card stack" style={{ gap: 10 }}>
            <div className="row">
              <h2 style={{ margin: 0 }}>{g.name}</h2>
              <span className="spacer" />
              <label className="row small muted">Saved so far
                <input type="number" defaultValue={g.saved} key={g.saved} style={{ width: 120 }}
                  onBlur={(e) => upsertGoal({ ...g, saved: Number(e.target.value) || 0 })} />
              </label>
              <button className="btn small danger" onClick={() => confirm(`Delete goal "${g.name}"?`) && deleteGoal(g.id)}>Delete</button>
            </div>
            <ProgressBar value={g.saved} max={g.target} />
            <div className="row small muted">
              <span>{fmt.money(g.saved)} of {fmt.money(g.target)} ({fmt.pct(g.target ? g.saved / g.target : 0)})</span>
              <span className="spacer" />
              {remaining === 0 ? <span className="badge good">Reached 🎉</span> : (
                <>
                  {g.deadline && <span>Need <b>{fmt.money(perMonth)}</b>/month to reach it by {g.deadline}</span>}
                  {Number.isFinite(etaMonths) && <span>· At your usual pace: ~{etaMonths} months</span>}
                </>
              )}
            </div>
          </div>
        );
      })}
      <form className="card row" onSubmit={(e) => {
        e.preventDefault();
        if (!draft.name || draft.target <= 0) return;
        upsertGoal({ ...draft, id: uid('g_') });
        setDraft({ id: '', name: '', target: 0, saved: 0 });
      }}>
        <label className="field">Goal<input type="text" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. Emergency buffer" required /></label>
        <label className="field">Target<input type="number" min={1} value={draft.target || ''} onChange={(e) => setDraft({ ...draft, target: Number(e.target.value) })} required /></label>
        <label className="field">Already saved<input type="number" min={0} value={draft.saved || ''} onChange={(e) => setDraft({ ...draft, saved: Number(e.target.value) })} /></label>
        <label className="field">Deadline (optional)<input type="date" value={draft.deadline ?? ''} onChange={(e) => setDraft({ ...draft, deadline: e.target.value || undefined })} /></label>
        <button className="btn primary" type="submit" style={{ alignSelf: 'flex-end' }}>Add goal</button>
      </form>
    </div>
  );
}
