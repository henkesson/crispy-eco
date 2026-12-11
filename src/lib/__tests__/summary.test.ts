import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES, DEFAULT_RULES, DEFAULT_SETTINGS } from '../defaults';
import { generateDemoCsv } from '../demo';
import { makeFormatter } from '../format';
import { applyMapping, guessMapping, mergeTransactions, parseCsv } from '../importer';
import { emptyData } from '../store';
import { buildFinanceSummary, DEFAULT_SUMMARY_OPTIONS } from '../summary';

const fmt = makeFormatter(DEFAULT_SETTINGS);
const f = parseCsv(generateDemoCsv(new Date('2026-01-15'), 3));
const txs = mergeTransactions([], applyMapping(f, guessMapping(f)).txs, { account: 'Demo', importId: 'd', rules: DEFAULT_RULES }).added;
txs.find((t) => t.description.includes('ELGIGANTEN'))!.tags = ['business'];
const data = { ...emptyData(), transactions: txs, categories: DEFAULT_CATEGORIES };

describe('buildFinanceSummary', () => {
  const s = buildFinanceSummary(data, fmt);

  it('covers 12 complete months and the main sections', () => {
    expect(s).toContain('2025-01 to 2025-12 (12 complete months)');
    for (const h of ['## Totals', '## Month by month', '## Spending by category', '## Recurring payments', '## Enskild firma', '## Observations']) expect(s).toContain(h);
    expect(s).toMatch(/SPOTIFY.*monthly/);
  });

  it('leaves out individual transactions and account numbers by default', () => {
    expect(s).not.toContain('## All transactions');
    expect(s).not.toContain('123 456 789');
    expect(s).not.toContain('KORTKÖP');
  });

  it('adds recent transactions and firma marks when asked', () => {
    const full = buildFinanceSummary(data, fmt, { ...DEFAULT_SUMMARY_OPTIONS, includeTransactions: true, transactionDays: 3650 });
    expect(full).toContain('## All transactions');
    expect(full).toContain('[firma]');
  });

  it('can leave out the business section', () => {
    expect(buildFinanceSummary(data, fmt, { ...DEFAULT_SUMMARY_OPTIONS, includeBusiness: false })).not.toContain('enskild firma');
  });

  it('is empty without data', () => {
    expect(buildFinanceSummary(emptyData(), fmt)).toBe('');
  });
});
