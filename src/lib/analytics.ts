import { merchantKey } from './categorize';
import { UNCATEGORIZED } from './defaults';
import type { Category, Transaction } from './types';
import { addMonths, daysBetween, median, monthKey, monthRange, sum } from './util';

export type CatMap = Map<string, Category>;

export const catMap = (cats: Category[]): CatMap => new Map(cats.map((c) => [c.id, c]));

export function kindOf(t: Transaction, cats: CatMap) {
  return cats.get(t.categoryId)?.kind ?? 'expense';
}

/** Spending is counted as a positive number. Refunds within an expense category reduce it. */
export function isExpenseTx(t: Transaction, cats: CatMap) {
  return kindOf(t, cats) === 'expense';
}
export function isIncomeTx(t: Transaction, cats: CatMap) {
  return kindOf(t, cats) === 'income';
}

export interface MonthSummary {
  month: string;
  income: number;
  expenses: number;
  net: number;
  savingsRate: number;
  saved: number; // money moved to savings/investments
  byCategory: Record<string, number>; // expenses positive
}

export function monthlySummaries(txs: Transaction[], cats: CatMap, from?: string, to?: string): MonthSummary[] {
  if (!txs.length) return [];
  const dates = txs.map((t) => t.date).sort();
  const months = monthRange(from ?? monthKey(dates[0]), to ?? monthKey(dates[dates.length - 1]));
  const map = new Map<string, MonthSummary>(
    months.map((m) => [m, { month: m, income: 0, expenses: 0, net: 0, savingsRate: 0, saved: 0, byCategory: {} }]),
  );
  for (const t of txs) {
    const s = map.get(monthKey(t.date));
    if (!s) continue;
    const kind = kindOf(t, cats);
    if (kind === 'income') s.income += t.amount;
    else if (kind === 'expense') {
      s.expenses += -t.amount;
      s.byCategory[t.categoryId] = (s.byCategory[t.categoryId] ?? 0) - t.amount;
    } else if (t.categoryId === 'savings') s.saved += -t.amount;
  }
  for (const s of map.values()) {
    s.net = s.income - s.expenses;
    s.savingsRate = s.income > 0 ? s.net / s.income : 0;
  }
  return months.map((m) => map.get(m)!);
}

export function totals(summaries: MonthSummary[]) {
  const income = sum(summaries.map((s) => s.income));
  const expenses = sum(summaries.map((s) => s.expenses));
  const saved = sum(summaries.map((s) => s.saved));
  const byCategory: Record<string, number> = {};
  for (const s of summaries) for (const [k, v] of Object.entries(s.byCategory)) byCategory[k] = (byCategory[k] ?? 0) + v;
  return { income, expenses, net: income - expenses, saved, savingsRate: income > 0 ? (income - expenses) / income : 0, byCategory, months: summaries.length };
}

export function latestMonth(txs: Transaction[]): string {
  let max = '';
  for (const t of txs) if (t.date > max) max = t.date;
  return max ? monthKey(max) : new Date().toISOString().slice(0, 7);
}

export function latestDate(txs: Transaction[]): string {
  let max = '';
  for (const t of txs) if (t.date > max) max = t.date;
  return max || new Date().toISOString().slice(0, 10);
}

/** Balance over time: end-of-month balance per account, summed. Requires a balance column. */
export function balanceSeries(txs: Transaction[]): { month: string; balance: number }[] {
  const withBal = txs.filter((t) => t.balance !== undefined);
  if (withBal.length < txs.length * 0.5 || !withBal.length) return [];
  const byAccount = new Map<string, Transaction[]>();
  for (const t of withBal) {
    if (!byAccount.has(t.account)) byAccount.set(t.account, []);
    byAccount.get(t.account)!.push(t);
  }
  const dates = withBal.map((t) => t.date).sort();
  const months = monthRange(monthKey(dates[0]), monthKey(dates[dates.length - 1]));
  const out = months.map((m) => ({ month: m, balance: 0 }));
  for (const list of byAccount.values()) {
    // Banks list newest first, and the balance is "after this transaction". Keep original order within a day
    // by relying on the stable sort of the import order.
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    let idx = 0;
    let last: number | undefined;
    for (const o of out) {
      while (idx < sorted.length && monthKey(sorted[idx].date) <= o.month) {
        last = endOfDayBalance(sorted, idx);
        idx++;
      }
      if (last !== undefined) o.balance += last;
    }
  }
  return out;
}

function endOfDayBalance(sorted: Transaction[], idx: number): number {
  // For the last transaction of a day, the "end of day" balance is the one that equals the
  // previous end-of-day balance plus all of that day's amounts. Approximate: take the balance of the
  // transaction on that day whose balance minus its amount is not another tx's balance on the same day.
  const day = sorted[idx].date;
  const same = sorted.filter((t) => t.date === day);
  if (same.length === 1) return same[0].balance!;
  const balances = new Set(same.map((t) => t.balance!.toFixed(2)));
  const firsts = same.filter((t) => !balances.has((t.balance! - t.amount).toFixed(2)));
  const startBal = firsts.length ? firsts[0].balance! - firsts[0].amount : same[0].balance! - same[0].amount;
  return startBal + sum(same.map((t) => t.amount));
}

export interface Recurring {
  merchant: string;
  categoryId: string;
  count: number;
  averageAmount: number; // positive cost per charge
  intervalDays: number;
  cadence: 'weekly' | 'monthly' | 'quarterly' | 'yearly';
  monthlyCost: number;
  yearlyCost: number;
  lastDate: string;
  nextExpected: string;
  active: boolean;
  priceChange?: { from: number; to: number };
  transactions: Transaction[];
}

/** Find payments that repeat on a regular schedule with a similar amount. */
export function detectRecurring(txs: Transaction[], cats: CatMap): Recurring[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of txs) {
    if (t.amount >= 0 || kindOf(t, cats) !== 'expense') continue;
    const k = merchantKey(t.description);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(t);
  }
  const end = latestDate(txs);
  const out: Recurring[] = [];
  for (const [merchant, list] of groups) {
    if (list.length < 3) continue;
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    // collapse multiple charges on the same day
    const gaps: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      const g = daysBetween(sorted[i - 1].date, sorted[i].date);
      if (g > 0) gaps.push(g);
    }
    if (gaps.length < 2) continue;
    const interval = median(gaps);
    const cadence =
      interval >= 5 && interval <= 9 ? 'weekly'
      : interval >= 26 && interval <= 35 ? 'monthly'
      : interval >= 85 && interval <= 97 ? 'quarterly'
      : interval >= 350 && interval <= 380 ? 'yearly'
      : null;
    if (!cadence) continue;
    // regularity: most gaps within ±30% of the median
    const regular = gaps.filter((g) => Math.abs(g - interval) <= interval * 0.3).length / gaps.length;
    if (regular < 0.7) continue;
    const amounts = sorted.map((t) => -t.amount);
    const medAmt = median(amounts);
    const similar = amounts.filter((a) => Math.abs(a - medAmt) <= Math.max(medAmt * 0.25, 5)).length / amounts.length;
    if (similar < 0.7) continue;
    if (cadence === 'weekly' && sorted.length < 6) continue;
    const recent = amounts.slice(-3);
    const early = amounts.slice(0, 3);
    const recentMed = median(recent);
    const earlyMed = median(early);
    const lastDate = sorted[sorted.length - 1].date;
    const factor = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 }[cadence];
    const next = new Date(Date.parse(lastDate) + interval * 86400000).toISOString().slice(0, 10);
    out.push({
      merchant,
      categoryId: mostCommon(sorted.map((t) => t.categoryId)),
      count: sorted.length,
      averageAmount: recentMed,
      intervalDays: Math.round(interval),
      cadence,
      monthlyCost: recentMed * factor,
      yearlyCost: recentMed * factor * 12,
      lastDate,
      nextExpected: next,
      active: daysBetween(lastDate, end) <= interval * 1.6 + 5,
      priceChange: Math.abs(recentMed - earlyMed) > Math.max(earlyMed * 0.05, 1) ? { from: earlyMed, to: recentMed } : undefined,
      transactions: sorted,
    });
  }
  return out.sort((a, b) => Number(b.active) - Number(a.active) || b.yearlyCost - a.yearlyCost);
}

function mostCommon<T>(xs: T[]): T {
  const c = new Map<T, number>();
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

export interface MerchantStat {
  merchant: string;
  total: number;
  count: number;
  categoryId: string;
}

export function topMerchants(txs: Transaction[], cats: CatMap, limit = 10): MerchantStat[] {
  const m = new Map<string, MerchantStat>();
  for (const t of txs) {
    if (!isExpenseTx(t, cats) || t.amount >= 0) continue;
    const k = merchantKey(t.description);
    const s = m.get(k) ?? { merchant: k, total: 0, count: 0, categoryId: t.categoryId };
    s.total += -t.amount;
    s.count++;
    m.set(k, s);
  }
  return [...m.values()].sort((a, b) => b.total - a.total).slice(0, limit);
}

/** Median monthly spend per category over the last `n` complete months. */
export function typicalMonthlySpend(summaries: MonthSummary[], n = 6): Record<string, number> {
  const recent = summaries.slice(-n);
  const cats = new Set(recent.flatMap((s) => Object.keys(s.byCategory)));
  const out: Record<string, number> = {};
  for (const c of cats) out[c] = median(recent.map((s) => Math.max(0, s.byCategory[c] ?? 0)));
  return out;
}

export type InsightTone = 'good' | 'warning' | 'info' | 'critical';
export interface Insight {
  id: string;
  tone: InsightTone;
  title: string;
  body: string;
  /** Estimated yearly amount at stake, used for sorting */
  impact?: number;
}

export function generateInsights(
  txs: Transaction[],
  categories: Category[],
  money: (n: number) => string,
): Insight[] {
  const cats = catMap(categories);
  const out: Insight[] = [];
  if (!txs.length) return out;
  const last = latestMonth(txs);
  // treat the latest month as partial unless it's the last day-ish
  const lastFull = latestDate(txs).slice(8) >= '27' ? last : addMonths(last, -1);
  const all = monthlySummaries(txs, cats, undefined, lastFull);
  const y1 = all.slice(-12);
  const y0 = all.slice(-24, -12);
  const t1 = totals(y1);
  const t0 = totals(y0);
  const name = (id: string) => cats.get(id)?.name ?? id;

  // 1. Savings rate
  if (t1.income > 0) {
    const rate = t1.savingsRate;
    const tone: InsightTone = rate >= 0.2 ? 'good' : rate >= 0.05 ? 'info' : rate >= 0 ? 'warning' : 'critical';
    let body = `Over the last ${y1.length} months you earned ${money(t1.income)} and spent ${money(t1.expenses)}, keeping ${money(t1.net)} (${(rate * 100).toFixed(0)}%).`;
    if (y0.length >= 6 && t0.income > 0) {
      const diff = rate - t0.savingsRate;
      body += ` That's ${Math.abs(diff * 100).toFixed(0)} percentage points ${diff >= 0 ? 'better' : 'worse'} than the year before (${(t0.savingsRate * 100).toFixed(0)}%).`;
    }
    body += rate < 0.2 ? ' A common target is to keep at least 20% of income.' : ' Nice — that is above the common 20% target.';
    out.push({ id: 'savings-rate', tone, title: `Savings rate: ${(rate * 100).toFixed(0)}%`, body, impact: Math.abs(t1.net) });
  }

  // 2. Categories growing year over year
  if (y0.length >= 6) {
    const scale0 = 12 / y0.length;
    const scale1 = 12 / y1.length;
    const changes = Object.keys({ ...t1.byCategory, ...t0.byCategory })
      .filter((c) => c !== UNCATEGORIZED)
      .map((c) => ({ c, now: (t1.byCategory[c] ?? 0) * scale1, before: (t0.byCategory[c] ?? 0) * scale0 }))
      .map((x) => ({ ...x, diff: x.now - x.before }))
      .filter((x) => x.diff > 1000 && x.before > 0 && x.diff / x.before > 0.15)
      .sort((a, b) => b.diff - a.diff)
      .slice(0, 3);
    for (const x of changes) {
      out.push({
        id: `growth-${x.c}`,
        tone: 'warning',
        title: `${name(x.c)} is up ${((x.diff / x.before) * 100).toFixed(0)}% year over year`,
        body: `You spent about ${money(x.now)} on ${name(x.c).toLowerCase()} in the last 12 months, compared with ${money(x.before)} the year before — ${money(x.diff)} more.`,
        impact: x.diff,
      });
    }
    const drops = Object.keys(t0.byCategory)
      .map((c) => ({ c, now: (t1.byCategory[c] ?? 0) * scale1, before: (t0.byCategory[c] ?? 0) * scale0 }))
      .filter((x) => x.before - x.now > 2000 && (x.before - x.now) / x.before > 0.2 && x.c !== UNCATEGORIZED)
      .sort((a, b) => b.before - b.now - (a.before - a.now))
      .slice(0, 2);
    for (const x of drops) {
      out.push({
        id: `drop-${x.c}`,
        tone: 'good',
        title: `You cut ${name(x.c).toLowerCase()} by ${(((x.before - x.now) / x.before) * 100).toFixed(0)}%`,
        body: `${money(x.now)} in the last 12 months versus ${money(x.before)} the year before. Keep it up!`,
        impact: x.before - x.now,
      });
    }
  }

  // 3. Subscriptions
  const rec = detectRecurring(txs, cats).filter((r) => r.active);
  if (rec.length) {
    const yearly = sum(rec.map((r) => r.yearlyCost));
    const top = rec.slice(0, 5).map((r) => `${r.merchant} (${money(r.monthlyCost)}/mo)`).join(', ');
    out.push({
      id: 'recurring',
      tone: 'info',
      title: `${rec.length} recurring payments cost ${money(yearly)} a year`,
      body: `Biggest: ${top}. Review the Recurring page — cancelling just one or two unused services is the easiest money you'll ever save.`,
      impact: yearly * 0.2,
    });
    for (const r of rec.filter((r) => r.priceChange && r.priceChange.to > r.priceChange.from).slice(0, 3)) {
      out.push({
        id: `price-${r.merchant}`,
        tone: 'warning',
        title: `${r.merchant} raised its price`,
        body: `From ${money(r.priceChange!.from)} to ${money(r.priceChange!.to)} per charge — ${money((r.priceChange!.to - r.priceChange!.from) * (r.yearlyCost / r.averageAmount))} more per year.`,
        impact: (r.priceChange!.to - r.priceChange!.from) * (r.yearlyCost / r.averageAmount),
      });
    }
  }

  // 4. Biggest discretionary categories → what a 20% cut would save
  const discretionary = ['restaurants', 'shopping', 'entertainment', 'travel', 'swish'];
  const disc = discretionary
    .map((c) => ({ c, v: (t1.byCategory[c] ?? 0) * (12 / Math.max(1, y1.length)) }))
    .filter((x) => x.v > 3000)
    .sort((a, b) => b.v - a.v)
    .slice(0, 2);
  for (const x of disc) {
    out.push({
      id: `cut-${x.c}`,
      tone: 'info',
      title: `Trimming ${name(x.c).toLowerCase()} by 20% saves ${money(x.v * 0.2)}/year`,
      body: `It's ${money(x.v)} a year (${money(x.v / 12)}/month). Set a budget on the Budgets page to keep an eye on it.`,
      impact: x.v * 0.2,
    });
  }

  // 5. Small frequent purchases
  const smalls = txs.filter((t) => t.date >= `${addMonths(lastFull, -11)}-01` && t.amount < 0 && t.amount > -150 && ['restaurants', 'groceries', 'shopping', 'transport', 'entertainment'].includes(t.categoryId));
  if (smalls.length > 100) {
    const tot = -sum(smalls.map((t) => t.amount));
    out.push({
      id: 'small',
      tone: 'info',
      title: `${smalls.length} small purchases added up to ${money(tot)}`,
      body: `Purchases under ${money(150)} in the last year — coffee, snacks, convenience stores. Individually tiny, together ${money(tot / 12)} a month.`,
      impact: tot * 0.2,
    });
  }

  // 6. Unusual months
  const recent = all.slice(-3);
  const base = all.slice(-15, -3);
  if (base.length >= 6) {
    for (const s of recent) {
      for (const [c, v] of Object.entries(s.byCategory)) {
        const typ = median(base.map((b) => b.byCategory[c] ?? 0));
        if (c !== UNCATEGORIZED && typ > 300 && v > typ * 2 && v - typ > 2000) {
          out.push({
            id: `spike-${s.month}-${c}`,
            tone: 'warning',
            title: `Unusually high ${name(c).toLowerCase()} in ${s.month}`,
            body: `${money(v)} compared with a typical ${money(typ)} per month.`,
            impact: v - typ,
          });
        }
      }
    }
  }

  // 7. Emergency buffer
  const bal = balanceSeries(txs);
  if (bal.length && t1.expenses > 0) {
    const current = bal[bal.length - 1].balance;
    const monthsCovered = current / (t1.expenses / y1.length);
    out.push({
      id: 'buffer',
      tone: monthsCovered >= 3 ? 'good' : monthsCovered >= 1 ? 'warning' : 'critical',
      title: `Your account balance covers ${monthsCovered.toFixed(1)} months of spending`,
      body: monthsCovered >= 3
        ? 'You have a healthy buffer (3+ months). Money beyond ~6 months could work harder in savings or investments.'
        : `A buffer of 3 months (${money((t1.expenses / y1.length) * 3)}) protects you from surprises. Consider building it before investing.`,
      impact: 0,
    });
  }

  // 8. Data quality
  const unc = txs.filter((t) => t.categoryId === UNCATEGORIZED);
  if (unc.length > txs.length * 0.05) {
    out.push({
      id: 'uncategorized',
      tone: 'info',
      title: `${unc.length} transactions are uncategorized`,
      body: `They total ${money(-sum(unc.filter((t) => t.amount < 0).map((t) => t.amount)))} of spending. Categorize them on the Transactions page (and tick "make a rule") so your insights get sharper.`,
      impact: 0,
    });
  }

  const order: Record<InsightTone, number> = { critical: 0, warning: 1, info: 2, good: 3 };
  return out.sort((a, b) => order[a.tone] - order[b.tone] || (b.impact ?? 0) - (a.impact ?? 0));
}
