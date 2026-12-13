/**
 * The "Claude as finance advisor" workflow: a profile with what the bank statement can't show,
 * an action plan that the app follows up on automatically, and a monthly check-in text
 * to paste into the user's Claude project.
 */
import { balanceSeries, catMap, detectRecurring, latestDate, latestMonth, monthlySummaries, totals, type CatMap } from './analytics';
import { hasTag, merchantKey } from './categorize';
import { BUSINESS_TAG, UNCATEGORIZED } from './defaults';
import type { Fmt } from './format';
import type { Action, AppData, Profile } from './types';
import { addMonths, monthKey, sum } from './util';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The latest month that is (nearly) complete in the data. */
export function lastCompleteMonth(data: AppData): string {
  const txs = data.transactions;
  if (!txs.length) return '';
  const last = latestMonth(txs);
  return latestDate(txs).slice(8) >= '27' ? last : addMonths(last, -1);
}

export function firstMonthOf(data: AppData): string {
  const txs = data.transactions;
  return txs.length ? monthKey(txs.reduce((a, t) => (t.date < a ? t.date : a), txs[0].date)) : '';
}

export const PROFILE_FIELDS: { key: keyof Profile; label: string; hint: string; long?: boolean }[] = [
  { key: 'age', label: 'Age', hint: 'e.g. 38' },
  { key: 'household', label: 'Household', hint: 'e.g. living with partner, one child (4). We split rent 50/50.' },
  { key: 'housing', label: 'Housing', hint: 'e.g. bostadsrätt, bought 2019, monthly fee 4 200 kr' },
  { key: 'work', label: 'Work & income', hint: 'e.g. employed full time + enskild firma on the side. Salary 42 000 kr/month before tax.', long: true },
  { key: 'goals', label: 'My goals', hint: 'e.g. buffer of 3 months\' spending by summer, save 500 000 kr for a house in 5 years, retire at 60', long: true },
  { key: 'savings', label: 'Savings & investments outside this account', hint: 'e.g. ISK 180 000 kr in global index funds, savings account 40 000 kr, tjänstepension via employer', long: true },
  { key: 'debts', label: 'Loans & debts', hint: 'e.g. mortgage 2.1 Mkr at 3.4 %, CSN 95 000 kr, car loan 60 000 kr', long: true },
  { key: 'business', label: 'Enskild firma', hint: 'e.g. web design, about 150 000 kr revenue per year, F-skatt, VAT reported yearly', long: true },
  { key: 'risk', label: 'Attitude to risk', hint: 'e.g. careful / balanced / fine with ups and downs for higher returns' },
  { key: 'other', label: 'Anything else Claude should know', hint: 'e.g. expecting parental leave next year, planning to sell the car', long: true },
];

export function profileFilled(p: Profile | undefined): number {
  return PROFILE_FIELDS.filter((f) => (p?.[f.key] ?? '').trim()).length;
}

/** Markdown lines describing the user's situation, or [] when the profile is empty. */
export function profileSection(p: Profile | undefined): string[] {
  const rows = PROFILE_FIELDS.filter((f) => (p?.[f.key] ?? '').trim()).map((f) => `- ${f.label}: ${p![f.key]!.trim().replace(/\s*\n\s*/g, '; ')}`);
  if (!rows.length) return [];
  return ['## About me', ...rows, ...(p?.updatedAt ? [`(Profile last updated ${p.updatedAt}.)`] : []), ''];
}

export interface TrackResult {
  text: string;
  tone: 'good' | 'warning' | 'info';
}

/** Automatic follow-up on an action, from the transactions. Null when the action isn't tracked. */
export function trackAction(a: Action, data: AppData, fmt: Fmt, upTo?: string, cats: CatMap = catMap(data.categories)): TrackResult | null {
  const t = a.track;
  if (!t) return null;
  const txs = data.transactions;
  const end = upTo ?? lastCompleteMonth(data);
  if (t.kind === 'category-cap') {
    const name = cats.get(t.categoryId)?.name ?? t.categoryId;
    const start = addMonths(monthKey(a.createdAt), 1);
    const before = monthlySummaries(txs, cats, addMonths(start, -7), addMonths(start, -2)).filter((s) => s.month >= firstMonthOf(data));
    const typical = before.length ? sum(before.map((s) => s.byCategory[t.categoryId] ?? 0)) / before.length : null;
    const beforeText = typical !== null ? ` Before: about ${fmt.money(typical)}/month.` : '';
    if (!end || start > end) {
      return { text: `Target: ${name} under ${fmt.money(t.monthly)}/month. No complete month since ${a.createdAt} yet.${beforeText}`, tone: 'info' };
    }
    const months = monthlySummaries(txs, cats, start, end);
    const list = months.map((s) => `${fmt.month(s.month)} ${fmt.money(Math.max(0, s.byCategory[t.categoryId] ?? 0))}`).join(', ');
    const lastSpent = Math.max(0, months[months.length - 1]?.byCategory[t.categoryId] ?? 0);
    const hits = months.filter((s) => (s.byCategory[t.categoryId] ?? 0) <= t.monthly).length;
    return {
      text: `Target: ${name} under ${fmt.money(t.monthly)}/month. Since then: ${list} (${hits} of ${months.length} months on target).${beforeText}`,
      tone: lastSpent <= t.monthly ? 'good' : 'warning',
    };
  }
  // stop-merchant
  const until = upTo ? `${upTo}-31` : '9999';
  const after = txs.filter((x) => x.amount < 0 && x.date > a.createdAt && x.date <= until && merchantKey(x.description) === t.merchant).sort((x, y) => x.date.localeCompare(y.date));
  if (!after.length) {
    // only call it a success once a normal billing cycle has passed in the data
    const dataEnd = latestDate(txs) < until ? latestDate(txs) : until;
    const days = (Date.parse(dataEnd) - Date.parse(a.createdAt)) / 86400000;
    return days >= 35
      ? { text: `Stop paying ${t.merchant}: no payments since ${a.createdAt}.`, tone: 'good' }
      : { text: `Stop paying ${t.merchant}: no payments since ${a.createdAt} so far (too early to tell).`, tone: 'info' };
  }
  return {
    text: `Stop paying ${t.merchant}: still paid ${after.length} time${after.length > 1 ? 's' : ''} since ${a.createdAt} (${fmt.money(-sum(after.map((x) => x.amount)))}), last on ${after[after.length - 1].date}.`,
    tone: 'warning',
  };
}

/** Markdown lines for the action plan. `since` = date of the previous check-in, to list what was finished since. */
export function actionsSection(data: AppData, fmt: Fmt, opts: { since?: string; upTo?: string } = {}): string[] {
  const actions = data.actions ?? [];
  const open = actions.filter((a) => a.status === 'open');
  const closed = actions.filter((a) => a.status !== 'open' && (!opts.since || (a.closedAt ?? '') >= opts.since));
  if (!open.length && !closed.length) return [];
  const cats = catMap(data.categories);
  const L = ['## My action plan'];
  if (open.length) {
    L.push('Still to do:');
    for (const a of open) {
      const tr = trackAction(a, data, fmt, opts.upTo, cats);
      L.push(`- [ ] ${a.text} (added ${a.createdAt})${tr ? `. Progress: ${tr.text}` : ''}`);
    }
  }
  if (closed.length) {
    L.push(opts.since ? 'Finished since my last check-in:' : 'Finished:');
    for (const a of closed) {
      const tr = trackAction(a, data, fmt, opts.upTo, cats);
      L.push(`- [${a.status === 'done' ? 'x' : '-'}] ${a.text} (${a.status === 'done' ? 'done' : 'decided against it'} ${a.closedAt ?? ''})${tr ? `. Progress: ${tr.text}` : ''}`);
    }
  }
  L.push('');
  return L;
}

export interface CheckInOptions {
  month: string;
  /** What happened this month, in the user's words */
  note: string;
  includeLargest: boolean;
}

/** The monthly check-in text for Claude. */
export function buildCheckIn(data: AppData, fmt: Fmt, opts: CheckInOptions): string {
  const txs = data.transactions;
  if (!txs.length || !opts.month) return '';
  const cats = catMap(data.categories);
  const name = (id: string) => cats.get(id)?.name ?? id;
  const m = (n: number) => fmt.money(n);
  const M = opts.month;
  const label = cap(fmt.monthLong(M));
  const first = firstMonthOf(data);
  const cur = monthlySummaries(txs, cats, M, M)[0];
  const typicalMonths = monthlySummaries(txs, cats, addMonths(M, -12), addMonths(M, -1)).filter((s) => s.month >= first);
  const typ = typicalMonths.length ? totals(typicalMonths) : null;
  const n = Math.max(1, typicalMonths.length);
  const lastYear = addMonths(M, -12) >= first ? monthlySummaries(txs, cats, addMonths(M, -12), addMonths(M, -12))[0] : null;
  const prevCheckIn = (data.checkins ?? []).filter((c) => c.month < M).sort((a, b) => a.month.localeCompare(b.month)).pop();
  const L: string[] = [];

  L.push(`# Monthly check-in: ${label}`, '');
  L.push(`Exported from my budgeting app. Amounts are in ${data.settings.currency}. ${prevCheckIn ? `My previous check-in covered ${cap(fmt.monthLong(prevCheckIn.month))}.` : 'This is my first monthly check-in.'}`);
  L.push('Income and spending exclude transfers between my own accounts and money moved to savings/investments (shown separately).');
  L.push('');

  L.push(...profileSection(data.profile));

  if (opts.note.trim()) L.push('## What happened this month (my own notes)', opts.note.trim(), '');

  L.push(`## ${label} in numbers`);
  const cols = [label, ...(typ ? [`Typical month*`] : []), ...(lastYear ? [cap(fmt.monthLong(lastYear.month))] : [])];
  L.push(`| | ${cols.join(' | ')} |`, `|---|${cols.map(() => '---:').join('|')}|`);
  const row = (title: string, f: (s: { income: number; expenses: number; net: number; saved: number; savingsRate: number }) => string) => {
    const typRow = typ ? { income: typ.income / n, expenses: typ.expenses / n, net: typ.net / n, saved: typ.saved / n, savingsRate: typ.savingsRate } : null;
    L.push(`| ${title} | ${[f(cur), ...(typRow ? [f(typRow)] : []), ...(lastYear ? [f(lastYear)] : [])].join(' | ')} |`);
  };
  row('Income', (s) => m(s.income));
  row('Spending', (s) => m(s.expenses));
  row('Left over', (s) => m(s.net));
  row('Savings rate', (s) => fmt.pct(s.savingsRate));
  row('Moved to savings', (s) => m(s.saved));
  if (typ) L.push(`*Average of the ${typicalMonths.length} month${typicalMonths.length > 1 ? 's' : ''} before ${label}.`);
  const bal = balanceSeries(txs);
  const balEnd = bal.find((b) => b.month === M);
  const balStart = bal.find((b) => b.month === addMonths(M, -1));
  if (balEnd) L.push(`Account balance at the end of the month: ${m(balEnd.balance)}${balStart ? ` (start of month: ${m(balStart.balance)})` : ''}.`);
  L.push('');

  const budgets = new Map(data.budgets.map((b) => [b.categoryId, b.monthly]));
  const ids = new Set([...Object.keys(cur.byCategory), ...(typ ? Object.keys(typ.byCategory) : [])]);
  const rows = [...ids]
    .map((id) => ({ id, now: Math.max(0, cur.byCategory[id] ?? 0), typical: typ ? Math.max(0, (typ.byCategory[id] ?? 0) / n) : 0 }))
    .filter((r) => r.now > 0.5 || r.typical > 0.5)
    .sort((a, b) => Math.abs(b.now - b.typical) - Math.abs(a.now - a.typical));
  if (rows.length) {
    const hasBudgets = rows.some((r) => budgets.has(r.id));
    L.push(`## Spending by category: ${label} compared with a typical month`);
    L.push(`| Category | ${label} | Typical | Difference${hasBudgets ? ' | Budget' : ''} |`, `|---|---:|---:|---:${hasBudgets ? '|---:' : ''}|`);
    for (const r of rows) {
      const d = r.now - r.typical;
      L.push(`| ${name(r.id)} | ${m(r.now)} | ${typ ? m(r.typical) : '–'} | ${typ ? (d >= 0 ? '+' : '−') + m(Math.abs(d)) : '–'}${hasBudgets ? ` | ${budgets.has(r.id) ? m(budgets.get(r.id)!) : ''}` : ''} |`);
    }
    const unc = cur.byCategory[UNCATEGORIZED];
    if (unc) L.push('', `Note: ${m(unc)} of this month's spending is still uncategorized.`);
    L.push('');
  }

  const monthTxs = txs.filter((x) => monthKey(x.date) === M);
  if (opts.includeLargest) {
    const largest = monthTxs.filter((x) => x.amount < 0 && cats.get(x.categoryId)?.kind === 'expense').sort((a, b) => a.amount - b.amount).slice(0, 10);
    if (largest.length) {
      L.push(`## Largest expenses in ${label}`);
      for (const x of largest) L.push(`- ${x.date} ${x.description} (${name(x.categoryId)}${hasTag(x, BUSINESS_TAG) ? ', firma' : ''}): ${m(-x.amount)}${x.note ? ` (note: ${x.note})` : ''}`);
      L.push('');
    }
  }

  const monthEnd = `${M}-31`;
  const recurring = detectRecurring(txs.filter((x) => x.date <= monthEnd), cats);
  const active = recurring.filter((r) => r.active);
  const isNew = active.filter((r) => monthKey(r.transactions[0].date) >= addMonths(M, -2));
  const changed = active.filter((r) => r.priceChange && monthKey(r.lastDate) >= addMonths(M, -1));
  const stopped = recurring.filter((r) => !r.active && monthKey(r.lastDate) >= addMonths(M, -3));
  if (active.length) {
    L.push('## Recurring payments');
    L.push(`${active.length} active, together ≈${m(sum(active.map((r) => r.monthlyCost)))}/month (≈${m(sum(active.map((r) => r.yearlyCost)))}/year).`);
    for (const r of isNew) L.push(`- New: ${r.merchant} (${name(r.categoryId)}), ${m(r.averageAmount)} ${r.cadence}`);
    for (const r of changed) L.push(`- Price change: ${r.merchant} from ${m(r.priceChange!.from)} to ${m(r.priceChange!.to)} (${r.cadence})`);
    for (const r of stopped) L.push(`- No longer charged: ${r.merchant} (last ${r.lastDate})`);
    L.push('');
  }

  if (data.goals.length) {
    L.push('## Savings goals');
    for (const g of data.goals) L.push(`- ${g.name}: ${m(g.saved)} of ${m(g.target)}${g.deadline ? `, deadline ${g.deadline}` : ''}`);
    L.push('');
  }

  const plan = actionsSection(data, fmt, { since: prevCheckIn?.date, upTo: M });
  if (plan.length) L.push(...plan);
  else L.push('## My action plan', 'Empty so far.', '');

  const biz = monthTxs.filter((x) => hasTag(x, BUSINESS_TAG));
  if (biz.length) {
    const costs = biz.filter((x) => x.amount < 0);
    L.push(`## Enskild firma in ${label} (business-tagged, incl. VAT)`);
    L.push(`- Costs: ${m(-sum(costs.map((x) => x.amount)))} (${costs.length} purchases${costs.some((x) => !x.note?.trim()) ? `, ${costs.filter((x) => !x.note?.trim()).length} without a note` : ''})`);
    const inc = sum(biz.filter((x) => x.amount > 0).map((x) => x.amount));
    if (inc) L.push(`- Income: ${m(inc)}`);
    L.push('');
  }

  L.push('---', '');
  L.push(`Please do my monthly check-in for ${label}:`);
  L.push(`1. How did ${label} go? Two to four sentences, compared with a typical month.`);
  L.push('2. Follow up on my action plan: what is working, what isn\'t, and should anything change or be dropped?');
  L.push('3. Point out anything unusual or worth a closer look.');
  L.push('4. Suggest at most three concrete actions for the coming month, with roughly what each is worth per month. End your answer with them as a checklist, one per line starting with "- [ ]", so I can paste them into my app.');
  return L.join('\n').trim() + '\n';
}

/** Pull actions out of Claude's reply: checklist lines ("- [ ] ..."), or plain bullet / numbered lines if there are none. */
export function parseActions(text: string, existing: string[] = []): string[] {
  const clean = (s: string) => s.replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const lines = text.split(/\r?\n/);
  const boxes = lines.map((l) => l.match(/^\s*(?:[-*•+]|\d+[.)])?\s*\[\s?[ xX]?\s?\]\s+(.+)$/)?.[1]).filter((x): x is string => !!x);
  const found = boxes.length ? boxes : lines.map((l) => l.match(/^\s*(?:[-*•+]|\d+[.)])\s+(.+)$/)?.[1]).filter((x): x is string => !!x);
  const seen = new Set(existing.map((e) => e.toLowerCase()));
  const out: string[] = [];
  for (const f of found.map(clean)) {
    if (f.length < 3 || seen.has(f.toLowerCase())) continue;
    seen.add(f.toLowerCase());
    out.push(f);
  }
  return out;
}

/** Standing instructions for the user's Claude project. */
export function projectInstructions(data: AppData): string {
  const firma = !!data.profile?.business?.trim() || data.transactions.some((t) => hasTag(t, BUSINESS_TAG));
  return `You are my personal finance sparring partner. I live in Sweden and amounts are in ${data.settings.currency}.${firma ? ' Alongside my private finances I run a small sole proprietorship (enskild firma).' : ''}

How I use this project:
- Once or twice a month I paste a "monthly check-in" from my budgeting app. It has my numbers, a short profile of my situation and goals, and my action plan with automatic progress tracking. Sometimes I paste a longer summary and ask a specific question.
- Base your answers on those numbers. Be concrete: name categories, shops and amounts, and say what a change is worth per month and per year.
- Compare with earlier check-ins in this project when you can, and follow up on my action plan: what worked, what didn't, and why.
- Prioritise. Give me the one to three changes that matter most for my goals, not a long list.
- Use the Swedish context: buffer savings, ISK and kapitalförsäkring, the pension system (allmän pension, tjänstepension, PPM), CSN, ränteavdrag, ROT/RUT${firma ? ', and the rules for enskild firma (F-skatt, egenavgifter, moms, periodiseringsfond, expansionsfond, NE-bilagan)' : ''}. Rules and limits change, so tell me when I should check the current figures with Skatteverket, Pensionsmyndigheten or CSN.
- When you suggest actions, end with them as a checklist, one per line starting with "- [ ]", so I can paste them into my app's action plan.
- Be honest: tell me when something looks risky, and also when I'm doing well. For big or hard-to-undo decisions (pension choices, ${firma ? 'tax planning for the firma, ' : ''}large loans or investments), say when it's worth asking an accountant or a licensed advisor.
- If something you need isn't in the data, ask me rather than guess.
- Answer in the language I write in.`;
}
