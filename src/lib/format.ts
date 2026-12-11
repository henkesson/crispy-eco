import type { Settings } from './types';

export function makeFormatter(settings: Settings) {
  const money = new Intl.NumberFormat(settings.locale, {
    style: 'currency',
    currency: settings.currency,
    maximumFractionDigits: 0,
  });
  const money2 = new Intl.NumberFormat(settings.locale, {
    style: 'currency',
    currency: settings.currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const compact = new Intl.NumberFormat(settings.locale, { notation: 'compact', maximumFractionDigits: 1 });
  const monthFmt = new Intl.DateTimeFormat(settings.locale, { month: 'short', year: 'numeric' });
  const monthLong = new Intl.DateTimeFormat(settings.locale, { month: 'long', year: 'numeric' });
  return {
    money: (n: number) => money.format(n),
    money2: (n: number) => money2.format(n),
    compact: (n: number) => compact.format(n),
    pct: (n: number) => `${(n * 100).toFixed(0)}%`,
    month: (key: string) => monthFmt.format(new Date(key + '-15')),
    monthLong: (key: string) => monthLong.format(new Date(key + '-15')),
  };
}

export type Fmt = ReturnType<typeof makeFormatter>;
