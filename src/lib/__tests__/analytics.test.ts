import { describe, expect, it } from 'vitest';
import { balanceSeries, catMap, detectRecurring, generateInsights, monthlySummaries, totals } from '../analytics';
import { categorize, merchantKey } from '../categorize';
import { DEFAULT_CATEGORIES, DEFAULT_RULES } from '../defaults';
import { generateDemoCsv } from '../demo';
import { applyMapping, guessMapping, mergeTransactions, parseCsv } from '../importer';

const cats = catMap(DEFAULT_CATEGORIES);

function demoTxs() {
  const f = parseCsv(generateDemoCsv(new Date('2026-01-01'), 3));
  const { txs } = applyMapping(f, guessMapping(f));
  return mergeTransactions([], txs, { account: 'Demo', importId: 'd', rules: DEFAULT_RULES }).added;
}

describe('categorize', () => {
  it('matches whole words only', () => {
    expect(categorize('KORTKÖP 240101 ICA NARA', -50, DEFAULT_RULES)).toBe('groceries');
    expect(categorize('AMERICAN EXPRESS', -50, DEFAULT_RULES)).not.toBe('groceries');
  });
  it('ignores missing Swedish characters', () => {
    expect(categorize('KORTKÖP 240101 HEMKOP CITY', -50, DEFAULT_RULES)).toBe('groceries');
    expect(categorize('PRESSBYRAN T-CENTRALEN', -25, DEFAULT_RULES)).toBe('restaurants');
  });
  it('respects direction', () => {
    expect(categorize('LÖN ACME AB', 30000, DEFAULT_RULES)).toBe('salary');
    expect(categorize('CSN', 3000, DEFAULT_RULES)).toBe('other-income');
    expect(categorize('CSN', -1500, DEFAULT_RULES)).toBe('loans');
  });
  it('puts tax payments in Taxes and refunds in income', () => {
    expect(categorize('SKATTEVERKET KVARSKATT', -4200, DEFAULT_RULES)).toBe('taxes');
    expect(categorize('BG 5050-1055 SKATTEVERKET', -1500, DEFAULT_RULES)).toBe('taxes');
    expect(categorize('FORDONSSKATT TRANSPORTSTYRELSEN', -1360, DEFAULT_RULES)).toBe('taxes');
    expect(categorize('SKATTEVERKET', 3800, DEFAULT_RULES)).toBe('other-income');
    expect(categorize('TAXI STOCKHOLM', -300, DEFAULT_RULES)).toBe('transport');
  });
  it('prefers savings over generic transfer', () => {
    expect(categorize('ÖVERFÖRING SPARKONTO', -3000, DEFAULT_RULES)).toBe('savings');
  });
  it('user rules beat built-in ones', () => {
    const rules = [...DEFAULT_RULES, { id: 'r1', pattern: 'ica', matchType: 'contains' as const, categoryId: 'shopping' }];
    expect(categorize('ICA MAXI', -1, rules)).toBe('shopping');
  });
});

describe('merchantKey', () => {
  it('strips card prefixes and numbers', () => {
    expect(merchantKey('KORTKÖP 240114 ICA NARA SODERMALM STOCKHOLM')).toBe('ICA NARA SODERMALM');
    expect(merchantKey('KORTKÖP SPOTIFY P1A2B3')).toBe('SPOTIFY P1A2B3');
  });
});

describe('analytics on demo data', () => {
  const txs = demoTxs();

  it('summarizes months', () => {
    const s = monthlySummaries(txs, cats);
    expect(s.length).toBeGreaterThanOrEqual(36);
    const t = totals(s.slice(-12));
    expect(t.income).toBeGreaterThan(300000);
    expect(t.expenses).toBeGreaterThan(100000);
    expect(t.saved).toBeGreaterThan(30000); // monthly savings transfer is not counted as spending
  });

  it('detects subscriptions and price increases', () => {
    const rec = detectRecurring(txs, cats);
    const spotify = rec.find((r) => r.merchant.startsWith('SPOTIFY'));
    expect(spotify).toBeDefined();
    expect(spotify!.cadence).toBe('monthly');
    expect(spotify!.active).toBe(true);
    expect(spotify!.priceChange).toEqual({ from: 119, to: 139 });
    expect(rec.some((r) => r.merchant.startsWith('NETFLIX'))).toBe(true);
    expect(rec.some((r) => r.merchant.startsWith('ICA'))).toBe(false);
  });

  it('tracks the balance', () => {
    const b = balanceSeries(txs);
    expect(b.length).toBeGreaterThan(30);
    // the export is newest first, so row 0 holds the final balance
    expect(b.at(-1)!.balance).toBeCloseTo(txs[0].balance!, 2);
  });

  it('produces insights', () => {
    const ins = generateInsights(txs, DEFAULT_CATEGORIES, (n) => n.toFixed(0));
    const ids = ins.map((i) => i.id);
    expect(ids).toContain('savings-rate');
    expect(ids).toContain('recurring');
    expect(ids.some((i) => i.startsWith('growth-restaurants'))).toBe(true);
  });
});
