import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { categorize, recategorizeAll, ruleMatches, withTag } from './categorize';
import { DEFAULT_CATEGORIES, DEFAULT_RULES, DEFAULT_SETTINGS, UNCATEGORIZED } from './defaults';
import { makeFormatter, type Fmt } from './format';
import { loadData, saveData } from './platform';
import type { Action, AppData, Budget, Category, CheckIn, Goal, ImportRecord, Profile, Rule, Settings, Transaction } from './types';
import { uid } from './util';

/** Today's date (local time) as YYYY-MM-DD */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function emptyData(): AppData {
  return {
    version: 1,
    transactions: [],
    categories: DEFAULT_CATEGORIES,
    rules: DEFAULT_RULES,
    budgets: [],
    goals: [],
    imports: [],
    settings: DEFAULT_SETTINGS,
    profile: {},
    actions: [],
    checkins: [],
    migrations: MIGRATIONS.map((m) => m.id),
  };
}

/**
 * Upgrades for data saved by older versions. Each adds what a new version introduced
 * (categories, built-in rules) without touching anything the user changed.
 */
const MIGRATIONS: { id: string; categories: string[]; extraPatterns?: string[] }[] = [
  { id: 'add-taxes', categories: ['taxes'], extraPatterns: ['skatteåterbäring', 'återbetalning skatt'] },
];

function migrate(d: AppData): AppData {
  const done = new Set(d.migrations ?? []);
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    const newCats = DEFAULT_CATEGORIES.filter((c) => m.categories.includes(c.id) && !d.categories.some((x) => x.id === c.id));
    // add the built-in rules that point at the new categories (or are entirely new seeds)
    const have = new Set(d.rules.map((r) => `${r.pattern}|${r.categoryId}|${r.direction ?? ''}`));
    const newRules = DEFAULT_RULES.filter((r) => m.categories.includes(r.categoryId) || m.extraPatterns?.includes(r.pattern))
      .filter((r) => !have.has(`${r.pattern}|${r.categoryId}|${r.direction ?? ''}`))
      .map((r) => ({ ...r, id: `seed-${m.id}-${r.id}` }));
    const rules = [...d.rules, ...newRules];
    // move only transactions that the new rules now place in a new category; hand-picked ones stay
    const transactions = d.transactions.map((t) => {
      if (t.manual) return t;
      const c = categorize(t.description, t.amount, rules);
      return m.categories.includes(c) && c !== t.categoryId ? { ...t, categoryId: c } : t;
    });
    d = { ...d, categories: [...d.categories, ...newCats], rules, transactions };
    done.add(m.id);
  }
  return { ...d, migrations: [...done] };
}

/** Validate and fill gaps in a loaded/imported backup. */
export function normalizeData(raw: unknown): AppData {
  const d = raw as Partial<AppData>;
  if (!d || typeof d !== 'object' || !Array.isArray(d.transactions)) throw new Error('Not a Crispy Eco backup file');
  const base = emptyData();
  const categories = Array.isArray(d.categories) && d.categories.length ? d.categories : base.categories;
  if (!categories.some((c) => c.id === UNCATEGORIZED)) categories.push(base.categories.find((c) => c.id === UNCATEGORIZED)!);
  return migrate({
    version: 1,
    migrations: d.migrations ?? [],
    transactions: d.transactions,
    categories,
    rules: Array.isArray(d.rules) ? d.rules : base.rules,
    budgets: Array.isArray(d.budgets) ? d.budgets : [],
    goals: Array.isArray(d.goals) ? d.goals : [],
    imports: Array.isArray(d.imports) ? d.imports : [],
    settings: { ...base.settings, ...(d.settings ?? {}) },
    profile: d.profile && typeof d.profile === 'object' ? d.profile : {},
    actions: Array.isArray(d.actions) ? d.actions : [],
    checkins: Array.isArray(d.checkins) ? d.checkins : [],
  });
}

interface Store {
  data: AppData;
  loaded: boolean;
  fmt: Fmt;
  addImport: (rec: ImportRecord, txs: Transaction[]) => void;
  removeImport: (id: string) => void;
  updateTransaction: (id: string, patch: Partial<Transaction>) => void;
  setCategoryFor: (ids: string[], categoryId: string) => void;
  setTag: (ids: string[], tag: string, on: boolean) => void;
  addRule: (rule: Omit<Rule, 'id'>, applyToExisting: boolean) => void;
  updateRule: (id: string, patch: Partial<Rule>) => void;
  deleteRule: (id: string) => void;
  reapplyRules: () => number;
  upsertCategory: (c: Category) => void;
  deleteCategory: (id: string) => void;
  setBudget: (b: Budget) => void;
  upsertGoal: (g: Goal) => void;
  deleteGoal: (id: string) => void;
  setSettings: (s: Partial<Settings>) => void;
  setProfile: (p: Partial<Profile>) => void;
  addActions: (texts: string[], track?: Action['track']) => void;
  updateAction: (id: string, patch: Partial<Action>) => void;
  deleteAction: (id: string) => void;
  recordCheckIn: (c: CheckIn) => void;
  replaceAll: (d: AppData) => void;
  resetAll: () => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(emptyData);
  const [loaded, setLoaded] = useState(false);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => {
    loadData()
      .then((d) => { if (d) setData(normalizeData(d)); })
      .catch((e) => console.error('Could not load saved data', e))
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    if (loaded) saveData(data).catch((e) => { console.error('Could not save data', e); alert('Could not save your data: ' + e); });
  }, [data, loaded]);

  const update = useCallback((fn: (d: AppData) => AppData) => setData((d) => fn(d)), []);

  const store = useMemo<Store>(() => ({
    data,
    loaded,
    fmt: makeFormatter(data.settings),
    addImport: (rec, txs) => update((d) => ({ ...d, imports: [...d.imports, rec], transactions: [...d.transactions, ...txs] })),
    removeImport: (id) => update((d) => ({ ...d, imports: d.imports.filter((i) => i.id !== id), transactions: d.transactions.filter((t) => t.importId !== id) })),
    updateTransaction: (id, patch) => update((d) => ({ ...d, transactions: d.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)) })),
    setCategoryFor: (ids, categoryId) => {
      const s = new Set(ids);
      update((d) => ({ ...d, transactions: d.transactions.map((t) => (s.has(t.id) ? { ...t, categoryId, manual: true } : t)) }));
    },
    setTag: (ids, tag, on) => {
      const s = new Set(ids);
      update((d) => ({ ...d, transactions: d.transactions.map((t) => (s.has(t.id) ? withTag(t, tag, on) : t)) }));
    },
    addRule: (rule, apply) => update((d) => {
      const r = { ...rule, id: uid('r_') };
      const rules = [...d.rules, r];
      if (!apply) return { ...d, rules };
      if (r.tag) {
        // tag rules only add their tag to matching transactions
        return { ...d, rules, transactions: d.transactions.map((t) => (ruleMatches(r, t.description, t.amount) ? withTag(t, r.tag!, true) : t)) };
      }
      return { ...d, rules, transactions: recategorizeAll(d.transactions, rules) };
    }),
    updateRule: (id, patch) => update((d) => ({ ...d, rules: d.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) })),
    deleteRule: (id) => update((d) => ({ ...d, rules: d.rules.filter((r) => r.id !== id) })),
    reapplyRules: () => {
      const d = dataRef.current;
      const next = recategorizeAll(d.transactions, d.rules);
      const changed = next.filter((t, i) => t !== d.transactions[i]).length;
      update((x) => ({ ...x, transactions: recategorizeAll(x.transactions, x.rules) }));
      return changed;
    },
    upsertCategory: (c) => update((d) => ({
      ...d,
      categories: d.categories.some((x) => x.id === c.id) ? d.categories.map((x) => (x.id === c.id ? c : x)) : [...d.categories, c],
    })),
    deleteCategory: (id) => update((d) => id === UNCATEGORIZED ? d : ({
      ...d,
      categories: d.categories.filter((c) => c.id !== id),
      rules: d.rules.filter((r) => r.categoryId !== id),
      budgets: d.budgets.filter((b) => b.categoryId !== id),
      transactions: d.transactions.map((t) => (t.categoryId === id ? { ...t, categoryId: UNCATEGORIZED, manual: false } : t)),
    })),
    setBudget: (b) => update((d) => ({
      ...d,
      budgets: b.monthly > 0 ? [...d.budgets.filter((x) => x.categoryId !== b.categoryId), b] : d.budgets.filter((x) => x.categoryId !== b.categoryId),
    })),
    upsertGoal: (g) => update((d) => ({ ...d, goals: d.goals.some((x) => x.id === g.id) ? d.goals.map((x) => (x.id === g.id ? g : x)) : [...d.goals, g] })),
    deleteGoal: (id) => update((d) => ({ ...d, goals: d.goals.filter((g) => g.id !== id) })),
    setSettings: (s) => update((d) => ({ ...d, settings: { ...d.settings, ...s } })),
    setProfile: (p) => update((d) => ({ ...d, profile: { ...d.profile, ...p, updatedAt: today() } })),
    addActions: (texts, track) => update((d) => ({
      ...d,
      actions: [...(d.actions ?? []), ...texts.map((text) => ({ id: uid('a_'), text, createdAt: today(), status: 'open' as const, ...(track ? { track } : {}) }))],
    })),
    updateAction: (id, patch) => update((d) => ({
      ...d,
      actions: (d.actions ?? []).map((a) => {
        if (a.id !== id) return a;
        const next = { ...a, ...patch };
        if (patch.status) next.closedAt = patch.status === 'open' ? undefined : today();
        return next;
      }),
    })),
    deleteAction: (id) => update((d) => ({ ...d, actions: (d.actions ?? []).filter((a) => a.id !== id) })),
    recordCheckIn: (c) => update((d) => ({ ...d, checkins: [...(d.checkins ?? []).filter((x) => x.month !== c.month), c] })),
    replaceAll: (d) => setData(d),
    resetAll: () => setData(emptyData()),
  }), [data, loaded, update]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside provider');
  return s;
}
