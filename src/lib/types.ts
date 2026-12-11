export type CategoryKind = 'expense' | 'income' | 'transfer';

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string;
}

export interface Transaction {
  id: string;
  /** ISO date, YYYY-MM-DD */
  date: string;
  description: string;
  /** Negative = money out, positive = money in */
  amount: number;
  balance?: number;
  account: string;
  categoryId: string;
  /** True when the user picked the category by hand; rules never override it. */
  manual?: boolean;
  note?: string;
  /** e.g. 'business' for expenses that belong to the sole proprietorship (enskild firma) */
  tags?: string[];
  importId: string;
}

export interface Rule {
  id: string;
  /** Case-insensitive text matched against the description */
  pattern: string;
  matchType: 'contains' | 'regex';
  categoryId: string;
  /** Optional: only match money in (>0) or money out (<0) */
  direction?: 'in' | 'out';
  /** When set, this is a tag rule: it adds this tag and does not change the category */
  tag?: string;
}

export interface Budget {
  categoryId: string;
  monthly: number;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  deadline?: string;
}

export interface ImportRecord {
  id: string;
  fileName: string;
  account: string;
  importedAt: string;
  added: number;
  skipped: number;
}

export interface Settings {
  currency: string;
  locale: string;
}

export interface AppData {
  version: 1;
  transactions: Transaction[];
  categories: Category[];
  rules: Rule[];
  budgets: Budget[];
  goals: Goal[];
  imports: ImportRecord[];
  settings: Settings;
  /** Upgrade steps already applied to this saved data */
  migrations?: string[];
}
