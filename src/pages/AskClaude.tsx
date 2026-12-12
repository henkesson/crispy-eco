import { useMemo, useState } from 'react';
import { Empty, go } from '../components/ui';
import { useStore } from '../lib/store';
import { copyText, isNative, openExternal } from '../lib/platform';
import { buildFinanceSummary, DEFAULT_SUMMARY_OPTIONS, SUGGESTED_QUESTIONS, type SummaryOptions } from '../lib/summary';

const CLAUDE_URL = 'https://claude.ai/new';

export function AskClaude() {
  const { data, fmt } = useStore();
  const [opts, setOpts] = useState<SummaryOptions>(DEFAULT_SUMMARY_OPTIONS);
  const [question, setQuestion] = useState('');
  const [status, setStatus] = useState<'' | 'copied' | 'failed'>('');
  const summary = useMemo(() => buildFinanceSummary(data, fmt, opts), [data, fmt, opts]);
  const hasBusiness = data.transactions.some((t) => t.tags?.length);

  if (!data.transactions.length) return <Empty title="No data yet"><button className="btn primary" onClick={() => go('import')}>Import a bank statement</button></Empty>;

  const prompt = summary + (question.trim() ? `\n---\n\nMy question: ${question.trim()}\n` : '\n---\n\nPlease start with a short overview of how I\'m doing and the most valuable things to look at.\n');
  const kb = new Blob([prompt]).size / 1024;

  const copyAndOpen = async () => {
    if (isNative) {
      // In the Mac app: copy first, then open claude.ai in the default browser.
      try { await copyText(prompt); setStatus('copied'); } catch { setStatus('failed'); }
      await openExternal(CLAUDE_URL);
      return;
    }
    // In a browser: open the tab synchronously (popup blockers), then copy.
    const tab = window.open(CLAUDE_URL, '_blank');
    try {
      await copyText(prompt);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
    tab?.focus();
  };

  const set = <K extends keyof SummaryOptions>(k: K, v: SummaryOptions[K]) => { setOpts({ ...opts, [k]: v }); setStatus(''); };

  return (
    <div className="stack">
      <div>
        <h1>Ask Claude ✨</h1>
        <p className="subtitle">Chat with Claude about your finances using your own Claude account. The app copies a summary, opens claude.ai, and you paste it in.</p>
      </div>

      <div className="card stack" style={{ gap: 12 }}>
        <label className="field">
          Your question (optional — you can also just ask in the chat)
          <textarea rows={3} value={question} onChange={(e) => { setQuestion(e.target.value); setStatus(''); }} placeholder="e.g. Where is my money going and what should I change first?" />
        </label>
        <div className="row" style={{ gap: 6 }}>
          {SUGGESTED_QUESTIONS.map((q) => (
            <button key={q} className="btn small" onClick={() => { setQuestion(q); setStatus(''); }} title={q}>{q.length > 48 ? q.slice(0, 46) + '…' : q}</button>
          ))}
        </div>
        <div className="row">
          <button className="btn primary" onClick={copyAndOpen}>Copy summary & open Claude</button>
          <span className="muted small">{kb.toFixed(0)} KB of text</span>
        </div>
        {status === 'copied' && (
          <div className="notice good">
            ✅ Copied! In the Claude tab, click the message box and paste with <b>⌘V</b>, then press Enter. Long pastes show up as an attachment — that's fine. Ask follow-up questions in the same chat.
          </div>
        )}
        {status === 'failed' && (
          <div className="notice warning">
            Couldn't copy automatically. Select all the text in the preview below (click it, then ⌘A, ⌘C) and paste it into Claude.
          </div>
        )}
      </div>

      <div className="card stack" style={{ gap: 10 }}>
        <h2 style={{ margin: 0 }}>What to include</h2>
        <div className="row">
          <label className="row small">Period
            <select value={opts.months} onChange={(e) => set('months', Number(e.target.value))}>
              <option value={6}>Last 6 months</option>
              <option value={12}>Last 12 months</option>
              <option value={24}>Last 24 months</option>
              <option value={36}>Last 36 months</option>
            </select>
          </label>
          <label className="row small"><input type="checkbox" checked={opts.includeMerchants} onChange={(e) => set('includeMerchants', e.target.checked)} /> Top shops & merchants</label>
          {hasBusiness && <label className="row small"><input type="checkbox" checked={opts.includeBusiness} onChange={(e) => set('includeBusiness', e.target.checked)} /> Enskild firma totals</label>}
          <label className="row small"><input type="checkbox" checked={opts.includeTransactions} onChange={(e) => set('includeTransactions', e.target.checked)} /> Individual transactions from the last</label>
          <select value={opts.transactionDays} disabled={!opts.includeTransactions} onChange={(e) => set('transactionDays', Number(e.target.value))} aria-label="Days of transactions">
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
            <option value={180}>6 months</option>
            <option value={365}>12 months</option>
          </select>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          🔒 Only what you see below is shared, and only when you paste it. By default that's totals and averages: no account numbers and no individual transactions. Include transactions if you want Claude to dig into specific purchases. Whatever you paste is stored in your Claude chat history.
        </p>
        <textarea readOnly value={prompt} rows={18} style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12, width: '100%' }} onFocus={(e) => e.target.select()} aria-label="Summary preview" />
      </div>
    </div>
  );
}
