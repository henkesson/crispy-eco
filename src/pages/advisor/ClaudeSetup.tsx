import { useState } from 'react';
import { CLAUDE_PROJECTS, isClaudeUrl } from '../../components/Claude';
import { projectInstructions } from '../../lib/advisor';
import { copyText, openExternal } from '../../lib/platform';
import { useStore } from '../../lib/store';

export function ClaudeSetup() {
  const { data, setProfile } = useStore();
  const instructions = projectInstructions(data);
  const [copied, setCopied] = useState(false);
  const saved = data.profile?.claudeUrl ?? '';
  const [url, setUrl] = useState(saved);
  const valid = isClaudeUrl(url);

  return (
    <div className="card stack" style={{ gap: 16 }}>
      <div>
        <h2 style={{ margin: '0 0 4px' }}>Set up a Claude project</h2>
        <p className="muted small" style={{ margin: 0 }}>
          A project is a folder in Claude with its own standing instructions. Keep all your finance chats in it: Claude then knows how
          you want advice, and can look back at earlier check-ins in the same project. Your action plan is part of every check-in too,
          so the follow-up works either way. Takes about 5 minutes, once.
        </p>
      </div>

      <ol className="steps">
        <li>
          <b>Create the project.</b> Open Claude's projects page, click <b>New project</b> (or <b>Create project</b>), name it <i>Crispy Eco</i> and create it.
          <div style={{ marginTop: 6 }}><button className="btn small" onClick={() => openExternal(CLAUDE_PROJECTS)}>Open Claude projects ↗</button></div>
        </li>
        <li>
          <b>Add the instructions.</b> In the project, find <b>Instructions</b> (sometimes "Set project instructions"), paste these and save.
          You can edit them, for example to add how you like answers.
          <div className="row" style={{ marginTop: 6 }}>
            <button className="btn small primary" onClick={async () => { try { await copyText(instructions); setCopied(true); } catch { setCopied(false); } }}>Copy instructions</button>
            {copied && <span className="badge good">Copied, paste with ⌘V</span>}
          </div>
          <textarea readOnly value={instructions} rows={12} style={{ marginTop: 8, width: '100%', fontSize: 13 }} onFocus={(e) => e.target.select()} aria-label="Project instructions" />
        </li>
        <li>
          <b>Connect it to the app.</b> Copy the project's address from your browser's address bar (it starts with <code>https://claude.ai/project/</code>) and paste it here.
          The check-in button will then open your project directly.
          <div className="row" style={{ marginTop: 6 }}>
            <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://claude.ai/project/…" style={{ flex: 1, minWidth: 280 }} aria-label="Claude project address" />
            <button className="btn small primary" disabled={(!valid && url.trim() !== '') || url.trim() === saved} onClick={() => setProfile({ claudeUrl: url.trim() })}>Save</button>
          </div>
          {url.trim() && !valid && <div className="muted small" style={{ marginTop: 4 }}>That doesn't look like a Claude address. It should start with https://claude.ai/</div>}
          {saved && saved === url.trim() && <div className="badge good" style={{ marginTop: 6 }}>Connected</div>}
        </li>
        <li>
          <b>Each month:</b> import your statement, then go to <a href="#/ask?tab=checkin">Monthly check-in</a>. The app copies the check-in and opens your project. Start a new chat there, paste and send.
        </li>
      </ol>
    </div>
  );
}
