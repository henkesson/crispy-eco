import { PROFILE_FIELDS, profileFilled } from '../../lib/advisor';
import { useStore } from '../../lib/store';

export function Profile() {
  const { data, setProfile } = useStore();
  const p = data.profile ?? {};
  const filled = profileFilled(p);
  return (
    <div className="card stack" style={{ gap: 14 }}>
      <div className="row">
        <h2 style={{ margin: 0 }}>About you</h2>
        <span className="badge">{filled} of {PROFILE_FIELDS.length} filled in</span>
        <span className="spacer" />
        {p.updatedAt && <span className="muted small">Last updated {p.updatedAt}</span>}
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        Your bank statement shows what you spend, not your situation. These answers go at the top of every check-in and summary,
        so Claude's advice fits your life and goals. Fill in what you're comfortable with and skip the rest. It's saved on your Mac
        and only shared when you paste a check-in into Claude.
      </p>
      {PROFILE_FIELDS.map((f) => (
        <label key={f.key} className="field">
          {f.label}
          {f.long ? (
            <textarea rows={2} defaultValue={p[f.key] ?? ''} placeholder={f.hint} onBlur={(e) => e.target.value !== (p[f.key] ?? '') && setProfile({ [f.key]: e.target.value })} />
          ) : (
            <input type="text" defaultValue={p[f.key] ?? ''} placeholder={f.hint} onBlur={(e) => e.target.value !== (p[f.key] ?? '') && setProfile({ [f.key]: e.target.value })} />
          )}
        </label>
      ))}
      <p className="muted small" style={{ margin: 0 }}>Saved automatically when you click outside a field.</p>
    </div>
  );
}
