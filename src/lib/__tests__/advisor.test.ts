import { describe, expect, it } from 'vitest';
import { actionsSection, buildCheckIn, lastCompleteMonth, parseActions, profileSection, projectInstructions, trackAction } from '../advisor';
import { merchantKey } from '../categorize';
import { DEFAULT_CATEGORIES, DEFAULT_RULES, DEFAULT_SETTINGS } from '../defaults';
import { generateDemoCsv } from '../demo';
import { makeFormatter } from '../format';
import { applyMapping, guessMapping, mergeTransactions, parseCsv } from '../importer';
import { emptyData, normalizeData } from '../store';
import { buildFinanceSummary } from '../summary';
import type { Action, AppData } from '../types';

const fmt = makeFormatter(DEFAULT_SETTINGS);
const f = parseCsv(generateDemoCsv(new Date('2026-01-15'), 3));
const txs = mergeTransactions([], applyMapping(f, guessMapping(f)).txs, { account: 'Demo', importId: 'd', rules: DEFAULT_RULES }).added;
const base: AppData = { ...emptyData(), transactions: txs, categories: DEFAULT_CATEGORIES };
const spotify = merchantKey(txs.find((t) => t.description.includes('SPOTIFY'))!.description);

const action = (p: Partial<Action>): Action => ({ id: 'a', text: 'Do something', createdAt: '2025-06-10', status: 'open', ...p });

describe('profile', () => {
  it('lists only filled fields, one line each', () => {
    const lines = profileSection({ age: '38', goals: 'Buffer by summer\nHouse in 5 years', debts: '  ' });
    expect(lines).toContain('- Age: 38');
    expect(lines).toContain('- My goals: Buffer by summer; House in 5 years');
    expect(lines.join('\n')).not.toContain('Loans');
  });
  it('is left out when empty', () => {
    expect(profileSection({})).toEqual([]);
    expect(buildFinanceSummary(base, fmt)).not.toContain('## About me');
  });
});

describe('trackAction', () => {
  it('reports a category target month by month', () => {
    const r = trackAction(action({ track: { kind: 'category-cap', categoryId: 'groceries', monthly: 100 } }), base, fmt, '2025-09')!;
    expect(r.text).toContain('0 of 3 months on target');
    expect(r.text).toMatch(/Before: about/);
    expect(r.tone).toBe('warning');
  });
  it('says when no full month has passed yet', () => {
    const r = trackAction(action({ createdAt: '2025-12-20', track: { kind: 'category-cap', categoryId: 'groceries', monthly: 100 } }), base, fmt, '2025-12')!;
    expect(r.text).toContain('No complete month');
    expect(r.tone).toBe('info');
  });
  it('checks whether a payment really stopped', () => {
    const still = trackAction(action({ track: { kind: 'stop-merchant', merchant: spotify } }), base, fmt)!;
    expect(still.tone).toBe('warning');
    expect(still.text).toMatch(/still paid \d+ times/);
    expect(trackAction(action({ createdAt: '2025-10-15', track: { kind: 'stop-merchant', merchant: spotify } }), base, fmt, '2025-11')!.text).toContain('still paid 1 time since');
    const early = trackAction(action({ createdAt: '2026-01-04', track: { kind: 'stop-merchant', merchant: spotify } }), base, fmt)!;
    expect(early.tone).toBe('info');
    expect(early.text).toContain('too early to tell');
    const noSpotify = { ...base, transactions: base.transactions.filter((t) => !(merchantKey(t.description) === spotify && t.date > '2025-10-01')) };
    const stopped = trackAction(action({ createdAt: '2025-10-01', track: { kind: 'stop-merchant', merchant: spotify } }), noSpotify, fmt)!;
    expect(stopped.tone).toBe('good');
    expect(stopped.text).not.toContain('too early');
  });
  it('is null for untracked actions', () => {
    expect(trackAction(action({}), base, fmt)).toBeNull();
  });
});

describe('buildCheckIn', () => {
  const data: AppData = {
    ...base,
    profile: { age: '38', goals: 'Three months of buffer' },
    actions: [
      action({ id: '1', text: 'Cancel Spotify', track: { kind: 'stop-merchant', merchant: spotify } }),
      action({ id: '2', text: 'Switch electricity contract', status: 'done', closedAt: '2025-11-20' }),
      action({ id: '3', text: 'Old idea', status: 'dropped', closedAt: '2025-08-01' }),
    ],
    checkins: [{ month: '2025-10', date: '2025-11-05' }],
  };
  const month = lastCompleteMonth(data);
  const c = buildCheckIn(data, fmt, { month, note: 'Bought winter tyres.', includeLargest: true });

  it('reviews the last complete month with comparisons', () => {
    expect(month).toBe('2025-12');
    expect(c).toMatch(/^# Monthly check-in: December 2025/);
    expect(c).toContain('previous check-in covered Oktober 2025');
    expect(c).toContain('Typical month*');
    expect(c).toContain('*Average of the 12 months before');
    expect(c).toContain('compared with a typical month');
    expect(c).toContain('## Largest expenses in December 2025');
    expect(c).toContain('Bought winter tyres.');
  });

  it('includes the profile and follows up on the action plan', () => {
    expect(c).toContain('- My goals: Three months of buffer');
    expect(c).toMatch(/- \[ \] Cancel Spotify \(added 2025-06-10\)\. Progress: Stop paying .* still paid/);
    expect(c).toContain('- [x] Switch electricity contract (done 2025-11-20)');
    // dropped before the previous check-in, so already discussed
    expect(c).not.toContain('Old idea');
  });

  it('asks Claude for a checklist the app can read back', () => {
    expect(c).toContain('starting with "- [ ]"');
  });

  it('can leave out individual purchases', () => {
    expect(buildCheckIn(data, fmt, { month, note: '', includeLargest: false })).not.toContain('## Largest expenses');
  });

  it('works for the very first month of data', () => {
    const first = buildCheckIn(base, fmt, { month: '2023-01', note: '', includeLargest: false });
    expect(first).toContain('This is my first monthly check-in');
    expect(first).not.toContain('Typical month');
  });

  it('adds profile and plan to the Ask Claude summary too', () => {
    const s = buildFinanceSummary(data, fmt);
    expect(s).toContain('## About me');
    expect(s).toContain('## My action plan');
    expect(actionsSection(base, fmt)).toEqual([]);
  });
});

describe('parseActions', () => {
  const reply = `Great month overall!

**Actions for January**
- [ ] Cancel **Viaplay** (saves ~1 500 kr/year)
- [ ] Move 2 000 kr/month to your ISK on payday
* [ ] Cancel Viaplay (saves ~1 500 kr/year)

Some other text
- a bullet that is not an action`;

  it('takes checklist lines and cleans them up', () => {
    expect(parseActions(reply)).toEqual(['Cancel Viaplay (saves ~1 500 kr/year)', 'Move 2 000 kr/month to your ISK on payday']);
  });
  it('skips actions already in the plan', () => {
    expect(parseActions(reply, ['move 2 000 kr/month to your ISK on payday'])).toEqual(['Cancel Viaplay (saves ~1 500 kr/year)']);
  });
  it('falls back to bullets and numbered lines', () => {
    expect(parseActions('1. Call the bank\n2) Review insurance\nplain text')).toEqual(['Call the bank', 'Review insurance']);
  });
});

describe('saved data', () => {
  it('keeps profile, actions and check-ins through a backup restore', () => {
    const d = normalizeData(JSON.parse(JSON.stringify({ ...base, profile: { age: '40' }, actions: [action({})], checkins: [{ month: '2025-12', date: '2026-01-02' }] })));
    expect(d.profile?.age).toBe('40');
    expect(d.actions).toHaveLength(1);
    expect(d.checkins).toHaveLength(1);
  });
  it('fills them in for data saved by older versions', () => {
    const { profile, actions, checkins, ...old } = base;
    void profile; void actions; void checkins;
    const d = normalizeData(old);
    expect(d.actions).toEqual([]);
    expect(d.profile).toEqual({});
  });
});

describe('projectInstructions', () => {
  it('mentions the firma only when there is one', () => {
    expect(projectInstructions(base)).not.toContain('enskild firma');
    expect(projectInstructions({ ...base, profile: { business: 'Web design' } })).toContain('enskild firma');
    expect(projectInstructions(base)).toContain('"- [ ]"');
  });
});
