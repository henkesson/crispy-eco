import { useState } from 'react';
import { parseActions } from '../lib/advisor';
import { copyText, isNative, openExternal } from '../lib/platform';
import { useStore } from '../lib/store';

export const CLAUDE_NEW = 'https://claude.ai/new';
export const CLAUDE_PROJECTS = 'https://claude.ai/projects';

export function isClaudeUrl(url: string): boolean {
  return /^https:\/\/claude\.ai\/\S*$/.test(url.trim());
}

/** Where "open Claude" goes: the user's own project if they've set one up. */
export function useClaudeUrl(): string {
  const { data } = useStore();
  const u = data.profile?.claudeUrl?.trim() ?? '';
  return isClaudeUrl(u) ? u : CLAUDE_NEW;
}

export type CopyStatus = '' | 'copied' | 'failed';

/** Copy text and open Claude. In a browser the tab must open first (popup blockers), in the app copy first. */
export async function copyAndOpenClaude(text: string, url: string): Promise<CopyStatus> {
  if (isNative) {
    let s: CopyStatus = 'copied';
    try { await copyText(text); } catch { s = 'failed'; }
    await openExternal(url);
    return s;
  }
  const tab = window.open(url, '_blank');
  let s: CopyStatus = 'copied';
  try { await copyText(text); } catch { s = 'failed'; }
  tab?.focus();
  return s;
}

export function CopyNotice({ status, project }: { status: CopyStatus; project: boolean }) {
  if (status === 'copied') {
    return (
      <div className="notice good">
        ✅ Copied! {project ? 'Claude opens in your Crispy Eco project: start a new chat there,' : 'In Claude,'} click the message box, paste with <b>⌘V</b> and press Enter.
        Long pastes show up as an attachment, which is fine.
      </div>
    );
  }
  if (status === 'failed') {
    return <div className="notice warning">Couldn't copy automatically. Open the preview below, select all the text (⌘A, ⌘C) and paste it into Claude.</div>;
  }
  return null;
}

/** Paste Claude's reply; the checklist lines become actions in the plan. */
export function PasteActions({ compact, onPlanPage }: { compact?: boolean; onPlanPage?: boolean }) {
  const { data, addActions } = useStore();
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [added, setAdded] = useState(0);
  const existing = (data.actions ?? []).filter((a) => a.status === 'open').map((a) => a.text);
  const found = text.trim() ? parseActions(text, existing) : [];

  const onText = (v: string) => {
    setText(v);
    setAdded(0);
    setPicked(new Set(parseActions(v, existing).map((_, i) => i)));
  };
  const add = () => {
    const chosen = found.filter((_, i) => picked.has(i));
    addActions(chosen);
    setAdded(chosen.length);
    setText('');
    setPicked(new Set());
  };

  return (
    <div className="stack" style={{ gap: 10 }}>
      {!compact && <h2 style={{ margin: 0 }}>Add Claude's suggestions to your plan</h2>}
      <p className="muted small" style={{ margin: 0 }}>
        Copy Claude's answer (or just the checklist at the end) and paste it here. Lines starting with <code>- [ ]</code> become actions you can follow up on next month.
      </p>
      <textarea rows={compact ? 3 : 5} value={text} onChange={(e) => onText(e.target.value)} placeholder="Paste Claude's reply here…" aria-label="Claude's reply" />
      {text.trim() && !found.length && <div className="notice warning">Didn't find any checklist lines. Ask Claude to "list the actions as a checklist starting with - [ ]", or add them by hand in the action plan.</div>}
      {found.length > 0 && (
        <div className="stack" style={{ gap: 6 }}>
          {found.map((f, i) => (
            <label key={i} className="row small" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
              <input type="checkbox" checked={picked.has(i)} onChange={(e) => {
                const n = new Set(picked);
                if (e.target.checked) n.add(i); else n.delete(i);
                setPicked(n);
              }} />
              <span>{f}</span>
            </label>
          ))}
          <div><button className="btn primary" disabled={!picked.size} onClick={add}>Add {picked.size} to my action plan</button></div>
        </div>
      )}
      {added > 0 && (
        <div className="notice good">
          Added {added} action{added > 1 ? 's' : ''}. {onPlanPage ? 'Click Track… on an action to have the app follow up automatically.' : <><a href="#/ask?tab=plan">Open the action plan</a> to have the app track progress automatically.</>}
        </div>
      )}
    </div>
  );
}
