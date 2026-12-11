import Papa from 'papaparse';
import { categorize, tagsFor } from './categorize';
import type { Rule, Transaction } from './types';
import { round2, uid } from './util';

export interface ColumnMapping {
  date: number;
  description: number;
  /** Signed amount column; -1 if using inflow/outflow */
  amount: number;
  inflow: number;
  outflow: number;
  balance: number;
  /** Extra columns appended to the description (e.g. "Meddelande") */
  extraDescription: number[];
  dateFormat: DateFormat;
  /** Flip signs if the bank reports expenses as positive numbers */
  invertSign: boolean;
}

export type DateFormat = 'YMD' | 'DMY' | 'MDY';

export interface ParsedFile {
  headers: string[];
  rows: string[][];
  headerRow: number;
  delimiter: string;
}

export interface RawTx {
  date: string;
  description: string;
  amount: number;
  balance?: number;
}

/** Parse a number in Swedish/European or US style. Returns NaN when not a number. */
export function parseAmount(raw: string | undefined): number {
  if (raw == null) return NaN;
  let s = String(raw).trim();
  if (!s) return NaN;
  s = s.replace(/[−–]/g, '-'); // unicode minus / en dash
  s = s.replace(/\s| | /g, '');
  s = s.replace(/(SEK|kr|EUR|€|USD|\$|NOK|DKK|GBP|£)/gi, '');
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  if (s.endsWith('-')) { negative = true; s = s.slice(0, -1); }
  if (s.startsWith('+')) s = s.slice(1);
  if (s.startsWith('-')) { negative = !negative; s = s.slice(1); }
  if (!/^[\d.,']+$/.test(s)) return NaN;
  s = s.replace(/'/g, '');
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    // the later separator is the decimal one
    if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (lastComma > -1) {
    // A single comma is a decimal separator (Swedish style); several commas are thousands separators.
    const commas = s.split(',').length - 1;
    s = commas > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (lastDot > -1) {
    const dots = s.split('.').length - 1;
    if (dots > 1) s = s.replace(/\./g, '');
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return NaN;
  return negative ? -n : n;
}

const pad = (n: number) => String(n).padStart(2, '0');

function validYMD(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1970 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Parse a date into YYYY-MM-DD. */
export function parseDate(raw: string | undefined, format: DateFormat = 'DMY'): string | null {
  if (!raw) return null;
  const s = raw.trim().split(/[ T]/)[0];
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return validYMD(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return validYMD(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    const a = +m[1], b = +m[2], y = +m[3];
    if (format === 'MDY') return validYMD(y, a, b);
    return validYMD(y, b, a);
  }
  return null;
}

/** Guess D/M vs M/D order from a sample of date strings. */
export function guessDateFormat(samples: string[]): DateFormat {
  let firstOver12 = 0, secondOver12 = 0, ymd = 0;
  for (const raw of samples) {
    const s = raw.trim();
    if (/^\d{4}/.test(s)) { ymd++; continue; }
    const m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.]/);
    if (!m) continue;
    if (+m[1] > 12) firstOver12++;
    if (+m[2] > 12) secondOver12++;
  }
  if (ymd >= samples.length / 2) return 'YMD';
  return secondOver12 > firstOver12 ? 'MDY' : 'DMY';
}

function looksLikeDate(s: string): boolean {
  return /^\s*(\d{4}[-/.]?\d{1,2}[-/.]?\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})(\s|T|$)/.test(s ?? '');
}

/** Pick the delimiter that splits the most lines into the same (>1) number of fields. */
export function detectDelimiter(text: string): string {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 40);
  let best = ',', bestScore = -1;
  for (const d of [';', '\t', ',', '|']) {
    const counts = new Map<number, number>();
    for (const l of lines) {
      const n = Papa.parse<string[]>(l, { delimiter: d }).data[0]?.length ?? 1;
      if (n > 1) counts.set(n, (counts.get(n) ?? 0) + 1);
    }
    const score = Math.max(0, ...counts.values());
    if (score > bestScore) { best = d; bestScore = score; }
  }
  return best;
}

/** Parse CSV text, auto-detecting delimiter and skipping bank preamble lines. */
export function parseCsv(text: string): ParsedFile {
  text = text.replace(/^﻿/, '');
  const result = Papa.parse<string[]>(text, { skipEmptyLines: 'greedy', delimiter: detectDelimiter(text) });
  const all = result.data.filter((r) => r.some((c) => c.trim() !== ''));
  // Header row = last row before the first row that contains a date, if it has no date itself.
  let firstData = all.findIndex((r) => r.some(looksLikeDate) && r.some((c) => !Number.isNaN(parseAmount(c)) && !looksLikeDate(c)));
  if (firstData === -1) firstData = 1;
  const headerRow = Math.max(0, firstData - 1);
  const hasHeader = firstData > 0 && !all[headerRow].some(looksLikeDate);
  const width = Math.max(...all.slice(firstData, firstData + 20).map((r) => r.length), 0);
  const headers = hasHeader
    ? Array.from({ length: width }, (_, i) => (all[headerRow][i] ?? '').trim() || `Column ${i + 1}`)
    : Array.from({ length: width }, (_, i) => `Column ${i + 1}`);
  const rows = all.slice(hasHeader ? firstData : headerRow).filter((r) => r.some(looksLikeDate));
  return { headers, rows, headerRow, delimiter: result.meta.delimiter };
}

const H = {
  date: /^(bokf|bokförings|bokforings|transaktionsdat|datum|date|booking|posted|transaction date|valutadag|reskontradatum)/i,
  // in priority order: the first pattern that matches a non-empty column wins
  description: [/beskrivning|description/i, /^text$|transaktionstext|rubrik|specifikation/i, /payee|merchant|mottagare|händelse|namn|name/i, /text|transaktion$/i, /referens|reference/i],
  extra: /(meddelande|message|memo|ytterligare|details|notering)/i,
  amount: /^(belopp|amount|summa|transaktionsbelopp|sum)/i,
  inflow: /(insättning|insattning|inbetalning|credit|in$|deposit)/i,
  outflow: /(uttag|utbetalning|debit|ut$|withdrawal)/i,
  balance: /(saldo|balance|bokfört saldo|behållning)/i,
};

/** Guess which column is which, using header names first and content second. */
export function guessMapping(file: ParsedFile): ColumnMapping {
  const { headers, rows } = file;
  const sample = rows.slice(0, 50);
  const filled = (i: number) => sample.filter((r) => (r[i] ?? '').trim()).length > sample.length * 0.5;
  const find = (re: RegExp | RegExp[], exclude: number[] = [], needFilled = true) => {
    for (const x of Array.isArray(re) ? re : [re]) {
      const i = headers.findIndex((h, i) => !exclude.includes(i) && x.test(h.trim()) && (!needFilled || filled(i)));
      if (i !== -1) return i;
    }
    return -1;
  };

  let date = find(H.date);
  if (date === -1) date = headers.findIndex((_, i) => sample.filter((r) => looksLikeDate(r[i] ?? '')).length > sample.length * 0.8);
  let balance = find(H.balance);
  let amount = find(H.amount, [date, balance]);
  const inflow = amount === -1 ? find(H.inflow, [date, balance], false) : -1;
  const outflow = amount === -1 ? find(H.outflow, [date, balance], false) : -1;

  const numericCols = headers
    .map((_, i) => i)
    .filter((i) => i !== date && sample.filter((r) => !Number.isNaN(parseAmount(r[i]))).length > sample.length * 0.8);
  if (amount === -1 && inflow === -1) {
    // amount = numeric column with mixed signs, balance = the other one
    const mixed = numericCols.find((i) => sample.some((r) => parseAmount(r[i]) < 0) && i !== balance);
    amount = mixed ?? numericCols.find((i) => i !== balance) ?? -1;
  }
  if (balance === -1 && numericCols.length >= 2) balance = numericCols.find((i) => i !== amount) ?? -1;

  const used = [date, amount, inflow, outflow, balance];
  let description = find(H.description, used);
  if (description === -1) {
    // longest average text column
    let best = -1, bestLen = 0;
    headers.forEach((_, i) => {
      if (used.includes(i)) return;
      const avg = sample.reduce((a, r) => a + (r[i]?.length ?? 0), 0) / (sample.length || 1);
      if (avg > bestLen) { bestLen = avg; best = i; }
    });
    description = best;
  }
  const extra = find(H.extra, [...used, description], false);

  return {
    date,
    description,
    amount,
    inflow,
    outflow,
    balance,
    extraDescription: extra === -1 ? [] : [extra],
    dateFormat: guessDateFormat(sample.map((r) => r[date] ?? '')),
    invertSign: false,
  };
}

export interface MapResult {
  txs: RawTx[];
  errors: { row: number; reason: string }[];
}

export function applyMapping(file: ParsedFile, map: ColumnMapping): MapResult {
  const txs: RawTx[] = [];
  const errors: MapResult['errors'] = [];
  file.rows.forEach((r, i) => {
    const date = parseDate(r[map.date], map.dateFormat);
    if (!date) return errors.push({ row: i + 1, reason: `Unreadable date "${r[map.date] ?? ''}"` });
    let amount: number;
    if (map.amount >= 0) amount = parseAmount(r[map.amount]);
    else {
      const inn = parseAmount(r[map.inflow]);
      const out = parseAmount(r[map.outflow]);
      amount = (Number.isNaN(inn) ? 0 : Math.abs(inn)) - (Number.isNaN(out) ? 0 : Math.abs(out));
      if (Number.isNaN(inn) && Number.isNaN(out)) amount = NaN;
    }
    if (Number.isNaN(amount)) return errors.push({ row: i + 1, reason: 'Unreadable amount' });
    if (map.invertSign) amount = -amount;
    const parts = [r[map.description], ...map.extraDescription.map((c) => r[c])]
      .map((s) => (s ?? '').trim())
      .filter((s, idx, arr) => s && arr.indexOf(s) === idx);
    const balance = map.balance >= 0 ? parseAmount(r[map.balance]) : NaN;
    txs.push({
      date,
      description: parts.join(' · ') || '(no description)',
      amount: round2(amount),
      balance: Number.isNaN(balance) ? undefined : round2(balance),
    });
  });
  return { txs, errors };
}

const dedupKey = (t: { account: string; date: string; amount: number; description: string }) =>
  `${t.account}|${t.date}|${t.amount.toFixed(2)}|${t.description.toLowerCase().replace(/\s+/g, ' ')}`;

/**
 * Merge new rows into existing ones. Overlapping statements are handled by counting:
 * if a (date, amount, text) combination appears N times in the file and M times already,
 * only max(0, N - M) are added — so genuine identical purchases on the same day survive.
 */
export function mergeTransactions(
  existing: Transaction[],
  incoming: RawTx[],
  opts: { account: string; importId: string; rules: Rule[] },
): { added: Transaction[]; skipped: number } {
  const have = new Map<string, number>();
  for (const t of existing) {
    const k = dedupKey(t);
    have.set(k, (have.get(k) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  const added: Transaction[] = [];
  let skipped = 0;
  for (const r of incoming) {
    const k = dedupKey({ ...r, account: opts.account });
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    if (n <= (have.get(k) ?? 0)) { skipped++; continue; }
    added.push({
      id: uid('t_'),
      date: r.date,
      description: r.description,
      amount: r.amount,
      balance: r.balance,
      account: opts.account,
      categoryId: categorize(r.description, r.amount, opts.rules),
      importId: opts.importId,
    });
    const tags = tagsFor(r.description, r.amount, opts.rules);
    if (tags.length) added[added.length - 1].tags = tags;
  }
  return { added, skipped };
}
