import { useEffect, useMemo, useState } from 'react';
import { CLAUDE_NEW, CopyNotice, copyAndOpenClaude, useClaudeUrl, type CopyStatus } from '../components/Claude';
import { Empty, go, Segmented } from '../components/ui';
import { useStore } from '../lib/store';
import { buildFinanceSummary, DEFAULT_SUMMARY_OPTIONS, SUGGESTED_QUESTIONS, type SummaryOptions } from '../lib/summary';
import { ActionPlan } from './advisor/ActionPlan';
import { CheckIn } from './advisor/CheckIn';
import { ClaudeSetup } from './advisor/ClaudeSetup';
import { Profile } from './advisor/Profile';

const TABS = [
  { value: 'checkin', label: '📅 Monthly check-in' },
  { value: 'ask', label: '💬 Ask a question' },
  { value: 'plan', label: '✅ Action plan' },
  { value: 'profile', label: '👤 My profile' },
  { value: 'setup', label: '⚙️ Set up Claude' },
] as const;
type Tab = (typeof TABS)[number]['value'];

function tabFromHash(): Tab {
  const t = new URLSearchParams(location.hash.split('?')[1] ?? '').get('tab');
  return TABS.some((x) => x.value === t) ? (t as Tab) : 'checkin';
}

export function AskClaude() {
  const { data } = useStore();
  const [tab, setTab] = useState<Tab>(tabFromHash);
  useEffect(() => {
    const on = () => setTab(tabFromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const goTab = (t: string) => go('ask', { tab: t });
  const open = (data.actions ?? []).filter((a) => a.status === 'open').length;

  return (
    <div className="stack">
      <div>
        <h1>Ask Claude ✨</h1>
        <p className="subtitle">Your monthly money talk with Claude, using your own Claude account. The app prepares the numbers; you paste them into Claude and decide what to do.</p>
      </div>
      <div><Segmented options={TABS.map((t) => ({ value: t.value, label: t.value === 'plan' && open ? `${t.label} (${open})` : t.label }))} value={tab} onChange={goTab} /></div>
      {tab === 'profile' ? <Profile /> : tab === 'setup' ? <ClaudeSetup /> : !data.transactions.length ? (
        <Empty title="No data yet"><button className="btn primary" onClick={() => go('import')}>Import a bank statement</button></Empty>
      ) : tab === 'checkin' ? <CheckIn goTab={goTab} /> : tab === 'plan' ? <ActionPlan /> : <AskQuestion />}
    </div>
  );
}

function AskQuestion() {
  const { data, fmt } = useStore();
  const url = useClaudeUrl();
  const [opts, setOpts] = useState<SummaryOptions>(DEFAULT_SUMMARY_OPTIONS);
  const [question, setQuestion] = useState('');
  const [status, setStatus] = useState<CopyStatus>('');
  const summary = useMemo(() => buildFinanceSummary(data, fmt, opts), [data, fmt, opts]);
  const hasBusiness = data.transactions.some((t) => t.tags?.length);

  const prompt = summary + (question.trim() ? `\n---\n\nMy question: ${question.trim()}\n` : '\n---\n\nPlease start with a short overview of how I\'m doing and the most valuable things to look at.\n');
  const kb = new Blob([prompt]).size / 1024;

  const copyAndOpen = async () => setStatus(await copyAndOpenClaude(prompt, url));

  const set = <K extends keyof SummaryOptions>(k: K, v: SummaryOptions[K]) => { setOpts({ ...opts, [k]: v }); setStatus(''); };

  return (
    <div className="stack">
      <p className="muted" style={{ margin: 0 }}>For questions outside the monthly check-in: the app copies a longer summary of your finances, with your profile and action plan, and opens Claude.</p>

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
        <CopyNotice status={status} project={url !== CLAUDE_NEW} />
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
        <textarea readOnly value={prompt} rows={18} className="mono" onFocus={(e) => e.target.select()} aria-label="Summary preview" />
      </div>
    </div>
  );
}
