import { describe, expect, it } from 'vitest';
import { categorize, hasTag, tagsFor, withTag } from '../categorize';
import { BUSINESS_TAG, DEFAULT_RULES } from '../defaults';
import { mergeTransactions } from '../importer';
import type { Rule } from '../types';

const tagRule: Rule = { id: 'r1', pattern: 'adobe', matchType: 'contains', categoryId: '', tag: BUSINESS_TAG, direction: 'out' };
const rules = [...DEFAULT_RULES, tagRule];

describe('business tag', () => {
  it('tag rules add a tag without changing the category', () => {
    expect(categorize('ADOBE CREATIVE CLOUD', -299, rules)).toBe('subscriptions');
    expect(tagsFor('ADOBE CREATIVE CLOUD', -299, rules)).toEqual([BUSINESS_TAG]);
    expect(tagsFor('ADOBE REFUND', 299, rules)).toEqual([]); // direction respected
    expect(tagsFor('SPOTIFY', -119, rules)).toEqual([]);
  });

  it('new imports get tagged', () => {
    const { added } = mergeTransactions([], [
      { date: '2025-01-01', description: 'ADOBE CREATIVE CLOUD', amount: -299 },
      { date: '2025-01-02', description: 'ICA', amount: -50 },
    ], { account: 'A', importId: 'i', rules });
    expect(hasTag(added[0], BUSINESS_TAG)).toBe(true);
    expect(added[1].tags).toBeUndefined();
  });

  it('withTag toggles and cleans up', () => {
    const t = { id: 'x', date: '2025-01-01', description: 'X', amount: -1, account: 'A', categoryId: 'shopping', importId: 'i' };
    const on = withTag(t, BUSINESS_TAG, true);
    expect(on.tags).toEqual([BUSINESS_TAG]);
    expect(withTag(on, BUSINESS_TAG, true)).toBe(on);
    expect(withTag(on, BUSINESS_TAG, false).tags).toBeUndefined();
  });
});
