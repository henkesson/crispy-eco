import { describe, expect, it } from 'vitest';
import { applyMapping, guessMapping, mergeTransactions, parseAmount, parseCsv, parseDate } from '../importer';
import { DEFAULT_RULES } from '../defaults';
import { generateDemoCsv } from '../demo';

describe('parseAmount', () => {
  it.each([
    ['-1 234,56', -1234.56],
    ['1.234,56', 1234.56],
    ['1,234.56', 1234.56],
    ['−45,00', -45],
    ['45,00-', -45],
    ['(12.50)', -12.5],
    ['+300', 300],
    ['1 000 kr', 1000],
    ['-89.9', -89.9],
    ['abc', NaN],
    ['', NaN],
  ])('%s → %s', (raw, expected) => {
    expect(parseAmount(raw)).toBe(expected);
  });
});

describe('parseDate', () => {
  it('handles common formats', () => {
    expect(parseDate('2024-01-31')).toBe('2024-01-31');
    expect(parseDate('20240131')).toBe('2024-01-31');
    expect(parseDate('31.01.2024', 'DMY')).toBe('2024-01-31');
    expect(parseDate('01/31/2024', 'MDY')).toBe('2024-01-31');
    expect(parseDate('2024-02-30')).toBeNull();
  });
});

describe('parseCsv + guessMapping', () => {
  it('reads a Swedbank-style export with a preamble line', () => {
    const csv = [
      '* Transaktioner Period 2024-01-01 – 2024-01-31',
      'Radnr;Clnr;Kontonr;Produkt;Valuta;Bokföringsdag;Transaktionsdag;Valutadag;Referens;Beskrivning;Belopp;Bokfört saldo',
      '1;8327;123;Privatkonto;SEK;2024-01-25;2024-01-25;2024-01-25;;LÖN ACME AB;32000,00;35000,00',
      '2;8327;123;Privatkonto;SEK;2024-01-24;2024-01-24;2024-01-24;;ICA NARA;-245,50;3000,00',
    ].join('\n');
    const f = parseCsv(csv);
    expect(f.headers[5]).toBe('Bokföringsdag');
    expect(f.rows).toHaveLength(2);
    const m = guessMapping(f);
    expect(f.headers[m.date]).toBe('Bokföringsdag');
    expect(f.headers[m.description]).toBe('Beskrivning');
    expect(f.headers[m.amount]).toBe('Belopp');
    expect(f.headers[m.balance]).toBe('Bokfört saldo');
    const { txs, errors } = applyMapping(f, m);
    expect(errors).toEqual([]);
    expect(txs[1]).toEqual({ date: '2024-01-24', description: 'ICA NARA', amount: -245.5, balance: 3000 });
  });

  it('reads a comma-separated export with separate in/out columns', () => {
    const csv = 'Date,Payee,Memo,Withdrawal,Deposit\n15/03/2024,Coffee Shop,latte,4.50,\n16/03/2024,Employer,,,"2,500.00"\n';
    const f = parseCsv(csv);
    const m = guessMapping(f);
    expect(m.amount).toBe(-1);
    const { txs } = applyMapping(f, m);
    expect(txs.map((t) => t.amount)).toEqual([-4.5, 2500]);
    expect(txs[0].description).toBe('Coffee Shop · latte');
    expect(txs[0].date).toBe('2024-03-15');
  });

  it('reads a headerless file by content', () => {
    const csv = '2024-05-01;SPOTIFY;-119,00;1000,00\n2024-05-02;LÖN;25000,00;26000,00\n';
    const f = parseCsv(csv);
    const m = guessMapping(f);
    const { txs } = applyMapping(f, m);
    expect(txs[0]).toMatchObject({ description: 'SPOTIFY', amount: -119, balance: 1000 });
  });
});

describe('mergeTransactions', () => {
  it('skips rows already imported but keeps genuine same-day duplicates', () => {
    const rows = [
      { date: '2024-01-01', description: 'PRESSBYRÅN', amount: -30 },
      { date: '2024-01-01', description: 'PRESSBYRÅN', amount: -30 },
      { date: '2024-01-02', description: 'ICA', amount: -100 },
    ];
    const first = mergeTransactions([], rows.slice(0, 1), { account: 'A', importId: 'i1', rules: DEFAULT_RULES });
    expect(first.added).toHaveLength(1);
    const second = mergeTransactions(first.added, rows, { account: 'A', importId: 'i2', rules: DEFAULT_RULES });
    expect(second.added).toHaveLength(2);
    expect(second.skipped).toBe(1);
    expect(second.added.find((t) => t.description === 'ICA')?.categoryId).toBe('groceries');
  });
});

describe('demo data round-trip', () => {
  it('parses the generated demo export end to end', () => {
    const f = parseCsv(generateDemoCsv(new Date('2026-01-01'), 3));
    const m = guessMapping(f);
    const { txs, errors } = applyMapping(f, m);
    expect(errors).toEqual([]);
    expect(txs.length).toBeGreaterThan(1000);
    expect(txs.every((t) => t.balance !== undefined)).toBe(true);
  });
});
