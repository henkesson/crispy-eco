import { describe, expect, it } from 'vitest';
import { normalizeData } from '../store';
import { DEFAULT_CATEGORIES, DEFAULT_RULES } from '../defaults';

describe('upgrading saved data', () => {
  // Data saved by the first version: no Taxes category, no tax rules, no migrations list
  const old = {
    version: 1,
    categories: DEFAULT_CATEGORIES.filter((c) => c.id !== 'taxes'),
    rules: DEFAULT_RULES.filter((r) => r.categoryId !== 'taxes' && r.pattern !== 'skatteåterbäring' && r.pattern !== 'skattekonto'),
    transactions: [
      { id: 'a', date: '2025-05-02', description: 'SKATTEVERKET KVARSKATT', amount: -4200, account: 'A', categoryId: 'uncategorized', importId: 'i' },
      { id: 'b', date: '2025-05-03', description: 'SKATTEVERKET', amount: -900, account: 'A', categoryId: 'housing', manual: true, importId: 'i' },
      { id: 'c', date: '2025-05-04', description: 'ICA', amount: -100, account: 'A', categoryId: 'shopping', importId: 'i' },
    ],
    budgets: [], goals: [], imports: [], settings: { currency: 'SEK', locale: 'sv-SE' },
  };

  it('adds Taxes, its rules, and moves matching transactions — but not hand-picked ones', () => {
    const d = normalizeData(structuredClone(old));
    expect(d.categories.some((c) => c.id === 'taxes')).toBe(true);
    expect(d.rules.some((r) => r.pattern === 'kvarskatt' && r.categoryId === 'taxes')).toBe(true);
    expect(d.transactions.find((t) => t.id === 'a')!.categoryId).toBe('taxes');
    expect(d.transactions.find((t) => t.id === 'b')!.categoryId).toBe('housing');
    expect(d.transactions.find((t) => t.id === 'c')!.categoryId).toBe('shopping'); // untouched
    expect(d.migrations).toContain('add-taxes');
  });

  it('runs only once, so a deleted Taxes category stays deleted', () => {
    const d = normalizeData(structuredClone(old));
    const without = { ...d, categories: d.categories.filter((c) => c.id !== 'taxes') };
    expect(normalizeData(without).categories.some((c) => c.id === 'taxes')).toBe(false);
  });
});
