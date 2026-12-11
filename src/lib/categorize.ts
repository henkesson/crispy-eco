import { UNCATEGORIZED } from './defaults';
import type { Rule, Transaction } from './types';

const regexCache = new Map<string, RegExp | null>();

function toRegex(pattern: string): RegExp | null {
  if (!regexCache.has(pattern)) {
    try {
      regexCache.set(pattern, new RegExp(pattern, 'i'));
    } catch {
      regexCache.set(pattern, null);
    }
  }
  return regexCache.get(pattern)!;
}

/** Lowercase and strip accents, so the rule "hemköp" matches the bank text "HEMKOP". */
export function fold(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ø/g, 'o').replace(/æ/g, 'ae');
}

/** Word-ish matching: 'ica' should match 'ICA NARA' but not 'AMERICAN'. */
function containsWord(haystack: string, needle: string): boolean {
  const n = fold(needle);
  let idx = haystack.indexOf(n);
  while (idx !== -1) {
    const before = idx === 0 ? ' ' : haystack[idx - 1];
    const after = haystack[idx + n.length] ?? ' ';
    const isWordChar = (c: string) => /[\p{L}\p{N}]/u.test(c);
    const startOk = !isWordChar(before) || !isWordChar(n[0]);
    const endOk = !isWordChar(after) || !isWordChar(n[n.length - 1]);
    if (startOk && endOk) return true;
    idx = haystack.indexOf(n, idx + 1);
  }
  return false;
}

export function ruleMatches(rule: Rule, description: string, amount: number): boolean {
  if (rule.direction === 'in' && amount <= 0) return false;
  if (rule.direction === 'out' && amount >= 0) return false;
  if (!rule.pattern.trim()) return false;
  if (rule.matchType === 'regex') return toRegex(rule.pattern)?.test(description) ?? false;
  return containsWord(fold(description), rule.pattern);
}

/**
 * User rules (non-seed) win over seed rules; among each group, longer/more specific
 * patterns win. Returns UNCATEGORIZED when nothing matches.
 */
export function categorize(description: string, amount: number, rules: Rule[]): string {
  const ranked = rankRules(rules);
  for (const r of ranked) if (!r.tag && ruleMatches(r, description, amount)) return r.categoryId;
  return UNCATEGORIZED;
}

/** Tags from every matching tag rule. */
export function tagsFor(description: string, amount: number, rules: Rule[]): string[] {
  const out = new Set<string>();
  for (const r of rules) if (r.tag && ruleMatches(r, description, amount)) out.add(r.tag);
  return [...out];
}

export function hasTag(t: Transaction, tag: string): boolean {
  return !!t.tags?.includes(tag);
}

export function withTag(t: Transaction, tag: string, on: boolean): Transaction {
  const has = hasTag(t, tag);
  if (has === on) return t;
  const tags = on ? [...(t.tags ?? []), tag] : (t.tags ?? []).filter((x) => x !== tag);
  return { ...t, tags: tags.length ? tags : undefined };
}

let rankedCache: { rules: Rule[]; ranked: Rule[] } | null = null;
function rankRules(rules: Rule[]): Rule[] {
  if (rankedCache?.rules === rules) return rankedCache.ranked;
  const ranked = [...rules].sort((a, b) => {
    const ua = a.id.startsWith('seed-') ? 1 : 0;
    const ub = b.id.startsWith('seed-') ? 1 : 0;
    if (ua !== ub) return ua - ub;
    // generic "transfer" seeds are a last resort, so "ÖVERFÖRING SPARKONTO" lands in savings
    const ta = a.categoryId === 'transfer' ? 1 : 0;
    const tb = b.categoryId === 'transfer' ? 1 : 0;
    if (ta !== tb) return ta - tb;
    if (!!a.direction !== !!b.direction) return a.direction ? -1 : 1;
    return b.pattern.length - a.pattern.length;
  });
  rankedCache = { rules, ranked };
  return ranked;
}

/** Re-apply rules to every non-manual transaction. */
export function recategorizeAll(txs: Transaction[], rules: Rule[]): Transaction[] {
  return txs.map((t) => {
    if (t.manual) return t;
    const c = categorize(t.description, t.amount, rules);
    return c === t.categoryId ? t : { ...t, categoryId: c };
  });
}

/**
 * Turn a raw bank description into a stable merchant name, e.g.
 * "KORTKÖP 230114 ICA NARA SODERMALM STOCKHOLM" → "ICA NARA SODERMALM".
 */
export function merchantKey(description: string): string {
  let s = description.toUpperCase();
  s = s.replace(/^(KORTKÖP|KORTKOP|KÖP|KOP|CARD PURCHASE|PURCHASE|BETALNING|BG|PG|AUTOGIRO|E-FAKTURA|EFAKTURA|DEBIT|POS|VISA|MC|RESERVERAT|PRELIMINÄR)\b[\s:.-]*/g, '');
  s = s.replace(/\b\d{2,}[\d/.-]*\b/g, ' '); // dates, card numbers, references
  s = s.replace(/[*#]+/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  const words = s.split(' ').filter(Boolean);
  return words.slice(0, 3).join(' ') || description.trim().toUpperCase();
}
