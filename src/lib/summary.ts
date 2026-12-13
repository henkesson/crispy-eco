import { catMap, detectRecurring, generateInsights, latestDate, latestMonth, monthlySummaries, topMerchants, totals, balanceSeries } from './analytics';
import { actionsSection, profileSection } from './advisor';
import { hasTag } from './categorize';
import { BUSINESS_TAG, UNCATEGORIZED } from './defaults';
import type { Fmt } from './format';
import type { AppData } from './types';
import { addMonths, monthKey, sum } from './util';

export interface SummaryOptions {
  /** Months of detail to include (monthly table, category averages) */
  months: number;
  includeTransactions: boolean;
  /** How many days of individual transactions to include */
  transactionDays: number;
  includeBusiness: boolean;
  includeMerchants: boolean;
}

export const DEFAULT_SUMMARY_OPTIONS: SummaryOptions = {
  months: 12,
  includeTransactions: false,
  transactionDays: 90,
  includeBusiness: true,
  includeMerchants: true,
};

/**
 * A plain-text (Markdown) summary of the user's finances, meant to be pasted into a chat with Claude.
 * Aggregates only, unless includeTransactions is on.
 */
export function buildFinanceSummary(data: AppData, fmt: Fmt, opts: SummaryOptions = DEFAULT_SUMMARY_OPTIONS): string {
  const txs = data.transactions;
  if (!txs.length) return '';
  const cats = catMap(data.categories);
  const name = (id: string) => cats.get(id)?.name ?? id;
  const m = (n: number) => fmt.money(n);
  const lastDate = latestDate(txs);
  const last = latestMonth(txs);
  // treat the latest month as complete only near its end
  const lastFull = lastDate.slice(8) >= '27' ? last : addMonths(last, -1);
  const firstMonth = monthKey(txs.reduce((a, t) => (t.date < a ? t.date : a), txs[0].date));
  const from = addMonths(lastFull, -(opts.months - 1)) < firstMonth ? firstMonth : addMonths(lastFull, -(opts.months - 1));
  const months = monthlySummaries(txs, cats, from, lastFull);
  const t = totals(months);
  const n = Math.max(1, months.length);
  const prevMonths = monthlySummaries(txs, cats, addMonths(from, -n), addMonths(from, -1)).filter((s) => s.month >= firstMonth);
  const prev = prevMonths.length >= n / 2 ? totals(prevMonths) : null;
  const L: string[] = [];

  L.push('# My personal finances');
  L.push('');
  L.push(`This is a summary exported from my private budgeting app. Amounts are in ${data.settings.currency}. Data covers ${firstMonth} to ${lastDate}; the summary below focuses on ${from} to ${lastFull} (${months.length} complete months).`);
  L.push('Income and spending exclude transfers between my own accounts and money moved to savings/investments (shown separately).');
  if (opts.includeBusiness && txs.some((x) => hasTag(x, BUSINESS_TAG))) {
    L.push('I also run a sole proprietorship (enskild firma). Some purchases are business costs paid from my private account; they are included in spending and listed separately at the end.');
  }
  L.push('Please answer using these numbers, be concrete, and say when something would need data that isn\'t here.');
  L.push('');
  L.push(...profileSection(data.profile));

  L.push(`## Totals (${from} to ${lastFull})`);
  L.push(`- Income: ${m(t.income)} (${m(t.income / n)}/month)`);
  L.push(`- Spending: ${m(t.expenses)} (${m(t.expenses / n)}/month)`);
  L.push(`- Left over: ${m(t.net)} (${m(t.net / n)}/month), savings rate ${fmt.pct(t.savingsRate)}`);
  if (t.saved) L.push(`- Moved to savings/investments: ${m(t.saved)}`);
  if (prev) L.push(`- Same length period before: income ${m(prev.income)}, spending ${m(prev.expenses)}, savings rate ${fmt.pct(prev.savingsRate)}`);
  const bal = balanceSeries(txs);
  if (bal.length) L.push(`- Account balance at end of data: ${m(bal[bal.length - 1].balance)}`);
  L.push('');

  L.push('## Month by month');
  L.push('| Month | Income | Spending | Left over | To savings |');
  L.push('|---|---:|---:|---:|---:|');
  for (const s of months) L.push(`| ${s.month} | ${m(s.income)} | ${m(s.expenses)} | ${m(s.net)} | ${m(s.saved)} |`);
  L.push('');

  L.push('## Spending by category');
  L.push(`| Category | Total | Per month | Share${prev ? ' | Previous period' : ''} |`);
  L.push(`|---|---:|---:|---:${prev ? '|---:' : ''}|`);
  for (const [id, v] of Object.entries(t.byCategory).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])) {
    L.push(`| ${name(id)} | ${m(v)} | ${m(v / n)} | ${fmt.pct(v / (t.expenses || 1))}${prev ? ` | ${m(prev.byCategory[id] ?? 0)}` : ''} |`);
  }
  const incomeByCat = new Map<string, number>();
  for (const x of txs) if (monthKey(x.date) >= from && monthKey(x.date) <= lastFull && cats.get(x.categoryId)?.kind === 'income') incomeByCat.set(x.categoryId, (incomeByCat.get(x.categoryId) ?? 0) + x.amount);
  if (incomeByCat.size) L.push('', `Income sources: ${[...incomeByCat].sort((a, b) => b[1] - a[1]).map(([id, v]) => `${name(id)} ${m(v)}`).join(', ')}.`);
  const unc = t.byCategory[UNCATEGORIZED];
  if (unc) L.push('', `Note: ${m(unc)} of spending is still uncategorized.`);
  L.push('');

  const periodTxs = txs.filter((x) => monthKey(x.date) >= from && monthKey(x.date) <= lastFull);
  if (opts.includeMerchants) {
    L.push('## Top places I spend money');
    for (const x of topMerchants(periodTxs, cats, 15)) L.push(`- ${x.merchant} (${name(x.categoryId)}): ${m(x.total)} over ${x.count} purchases`);
    L.push('');
  }

  const rec = detectRecurring(txs, cats).filter((r) => r.active);
  if (rec.length) {
    L.push('## Recurring payments (detected automatically)');
    for (const r of rec) {
      L.push(`- ${r.merchant} (${name(r.categoryId)}): ${m(r.averageAmount)} ${r.cadence}, ≈${m(r.yearlyCost)}/year${r.priceChange ? `, price changed from ${m(r.priceChange.from)}` : ''}`);
    }
    L.push(`Total ≈${m(sum(rec.map((r) => r.yearlyCost)))}/year.`, '');
  }

  if (data.budgets.length) {
    const cur = monthlySummaries(txs, cats, last, last)[0];
    L.push(`## Budgets (monthly) and spending so far in ${last} (data until ${lastDate})`);
    for (const b of data.budgets) L.push(`- ${name(b.categoryId)}: budget ${m(b.monthly)}, spent ${m(Math.max(0, cur?.byCategory[b.categoryId] ?? 0))}, typical ${m((t.byCategory[b.categoryId] ?? 0) / n)}/month`);
    L.push('');
  }

  if (data.goals.length) {
    L.push('## Savings goals');
    for (const g of data.goals) L.push(`- ${g.name}: ${m(g.saved)} of ${m(g.target)}${g.deadline ? `, deadline ${g.deadline}` : ''}`);
    L.push('');
  }

  if (opts.includeBusiness) {
    const biz = txs.filter((x) => hasTag(x, BUSINESS_TAG));
    if (biz.length) {
      L.push('## Enskild firma (business-tagged, amounts incl. VAT)');
      const years = [...new Set(biz.map((x) => x.date.slice(0, 4)))].sort();
      for (const y of years) {
        const yb = biz.filter((x) => x.date.startsWith(y));
        const costs = -sum(yb.filter((x) => x.amount < 0).map((x) => x.amount));
        const inc = sum(yb.filter((x) => x.amount > 0).map((x) => x.amount));
        L.push(`- ${y}: costs ${m(costs)} (${yb.filter((x) => x.amount < 0).length} purchases), income ${m(inc)}`);
      }
      L.push('');
    }
  }

  L.push(...actionsSection(data, fmt, { upTo: lastFull }));

  const insights = generateInsights(txs, data.categories, m);
  if (insights.length) {
    L.push('## Observations from the app');
    for (const i of insights) L.push(`- ${i.title}. ${i.body}`);
    L.push('');
  }

  if (opts.includeTransactions) {
    const since = new Date(Date.parse(lastDate) - opts.transactionDays * 86400000).toISOString().slice(0, 10);
    const recent = txs.filter((x) => x.date >= since).sort((a, b) => a.date.localeCompare(b.date));
    L.push(`## All transactions from ${since} to ${lastDate}`);
    L.push('| Date | Description | Category | Amount |');
    L.push('|---|---|---|---:|');
    for (const x of recent) {
      const desc = x.description.replace(/\|/g, '/') + (x.note ? ` (note: ${x.note.replace(/\|/g, '/')})` : '') + (hasTag(x, BUSINESS_TAG) && opts.includeBusiness ? ' [firma]' : '');
      L.push(`| ${x.date} | ${desc} | ${name(x.categoryId)} | ${fmt.money2(x.amount)} |`);
    }
    L.push('');
  }
  return L.join('\n').trim() + '\n';
}

export const SUGGESTED_QUESTIONS = [
  'How am I doing overall, and what are the three most effective changes I could make?',
  'Where could I realistically cut about 10% of my spending without hurting my quality of life?',
  'Which of my recurring payments look worth cancelling or renegotiating?',
  'Help me set realistic monthly budgets for each category.',
  'Am I saving enough? How should I split savings between a buffer and long-term investing?',
  'Did anything unusual happen in the last few months?',
];
