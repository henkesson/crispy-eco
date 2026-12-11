import type { Category, Rule, Settings } from './types';

export const UNCATEGORIZED = 'uncategorized';

/** Tag for transactions that belong to the enskild firma (deductible business costs / business income) */
export const BUSINESS_TAG = 'business';

export const DEFAULT_SETTINGS: Settings = { currency: 'SEK', locale: 'sv-SE' };

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'salary', name: 'Salary', kind: 'income', color: '#008a17' },
  { id: 'other-income', name: 'Other income', kind: 'income', color: '#00b894' },
  { id: 'housing', name: 'Housing & rent', kind: 'expense', color: '#257de0' },
  { id: 'utilities', name: 'Utilities & internet', kind: 'expense', color: '#2370cd' },
  { id: 'groceries', name: 'Groceries', kind: 'expense', color: '#f47230' },
  { id: 'restaurants', name: 'Restaurants & cafés', kind: 'expense', color: '#ec4647' },
  { id: 'transport', name: 'Transport', kind: 'expense', color: '#6a4ce2' },
  { id: 'car', name: 'Car & fuel', kind: 'expense', color: '#9887ef' },
  { id: 'shopping', name: 'Shopping', kind: 'expense', color: '#ee7fac' },
  { id: 'subscriptions', name: 'Subscriptions', kind: 'expense', color: '#f2a600' },
  { id: 'health', name: 'Health & fitness', kind: 'expense', color: '#00a888' },
  { id: 'entertainment', name: 'Entertainment', kind: 'expense', color: '#e24d8b' },
  { id: 'travel', name: 'Travel', kind: 'expense', color: '#338ced' },
  { id: 'insurance', name: 'Insurance', kind: 'expense', color: '#1757ac' },
  { id: 'loans', name: 'Loans & interest', kind: 'expense', color: '#0e3d7e' },
  { id: 'fees', name: 'Bank fees', kind: 'expense', color: '#666666' },
  { id: 'taxes', name: 'Taxes', kind: 'expense', color: '#8a5a00' },
  { id: 'gifts', name: 'Gifts & charity', kind: 'expense', color: '#d28e05' },
  { id: 'kids', name: 'Children', kind: 'expense', color: '#e76624' },
  { id: 'cash', name: 'Cash withdrawals', kind: 'expense', color: '#999999' },
  { id: 'savings', name: 'Savings & investments', kind: 'transfer', color: '#0aac23' },
  { id: 'transfer', name: 'Transfers (own accounts)', kind: 'transfer', color: '#9c9c9c' },
  { id: 'swish', name: 'Swish / P2P', kind: 'expense', color: '#eb6263' },
  { id: UNCATEGORIZED, name: 'Uncategorized', kind: 'expense', color: '#c4c4c4' },
];

type Seed = [pattern: string, categoryId: string, direction?: 'in' | 'out'];

// Starter rules: common Swedish + international merchants. Edit freely in Settings → Rules.
const SEEDS: Seed[] = [
  ['lön', 'salary', 'in'], ['salary', 'salary', 'in'], ['payroll', 'salary', 'in'],
  ['försäkringskassan', 'other-income', 'in'], ['skatteverket', 'other-income', 'in'], ['csn', 'other-income', 'in'],
  ['ränta', 'loans', 'out'], ['amortering', 'loans'], ['bolån', 'loans'], ['csn', 'loans', 'out'],
  ['hyra', 'housing'], ['brf', 'housing'], ['bostadsrätt', 'housing'], ['rent', 'housing'], ['hsb', 'housing'], ['riksbyggen', 'housing'],
  ['vattenfall', 'utilities'], ['ellevio', 'utilities'], ['fortum', 'utilities'], ['tibber', 'utilities'], ['e.on', 'utilities'],
  ['telia', 'utilities'], ['tele2', 'utilities'], ['telenor', 'utilities'], ['comviq', 'utilities'], ['bahnhof', 'utilities'], ['bredband', 'utilities'], ['hallon', 'utilities'], ['3 sverige', 'utilities'],
  ['ica', 'groceries'], ['coop', 'groceries'], ['willys', 'groceries'], ['hemköp', 'groceries'], ['lidl', 'groceries'], ['city gross', 'groceries'], ['mathem', 'groceries'], ['matsmart', 'groceries'], ['tempo', 'groceries'], ['netto', 'groceries'], ['axfood', 'groceries'],
  ['restaurang', 'restaurants'], ['pizzeria', 'restaurants'], ['sushi', 'restaurants'], ['café', 'restaurants'], ['cafe', 'restaurants'], ['espresso house', 'restaurants'], ['wayne', 'restaurants'], ['max hamburgare', 'restaurants'], ['mcdonald', 'restaurants'], ['burger king', 'restaurants'], ['foodora', 'restaurants'], ['wolt', 'restaurants'], ['uber eats', 'restaurants'], ['pressbyrån', 'restaurants'], ['7-eleven', 'restaurants'], ['bar ', 'restaurants'], ['pub', 'restaurants'],
  ['sl ', 'transport'], ['sl.se', 'transport'], ['västtrafik', 'transport'], ['skånetrafiken', 'transport'], ['sj ', 'transport'], ['uber', 'transport'], ['bolt', 'transport'], ['taxi', 'transport'], ['voi', 'transport'], ['lime', 'transport'],
  ['circle k', 'car'], ['preem', 'car'], ['okq8', 'car'], ['st1', 'car'], ['ingo', 'car'], ['easypark', 'car'], ['parkering', 'car'], ['trängselskatt', 'car'], ['bilprovning', 'car'], ['besikta', 'car'],
  ['spotify', 'subscriptions'], ['netflix', 'subscriptions'], ['hbo', 'subscriptions'], ['max.com', 'subscriptions'], ['disney', 'subscriptions'], ['viaplay', 'subscriptions'], ['youtube', 'subscriptions'], ['apple.com', 'subscriptions'], ['icloud', 'subscriptions'], ['google', 'subscriptions'], ['storytel', 'subscriptions'], ['bookbeat', 'subscriptions'], ['nextory', 'subscriptions'], ['audible', 'subscriptions'], ['amazon prime', 'subscriptions'], ['openai', 'subscriptions'], ['claude.ai', 'subscriptions'], ['anthropic', 'subscriptions'], ['microsoft', 'subscriptions'], ['adobe', 'subscriptions'], ['dropbox', 'subscriptions'],
  ['apotek', 'health'], ['apoteket', 'health'], ['kronans', 'health'], ['vårdcentral', 'health'], ['tandläkare', 'health'], ['folktandvården', 'health'], ['sats', 'health'], ['friskis', 'health'], ['nordic wellness', 'health'], ['actic', 'health'], ['gym', 'health'],
  ['bio ', 'entertainment'], ['filmstaden', 'entertainment'], ['steam', 'entertainment'], ['playstation', 'entertainment'], ['nintendo', 'entertainment'], ['ticketmaster', 'entertainment'], ['tickster', 'entertainment'], ['systembolaget', 'entertainment'],
  ['sas ', 'travel'], ['norwegian', 'travel'], ['ryanair', 'travel'], ['airbnb', 'travel'], ['booking.com', 'travel'], ['hotel', 'travel'], ['hotell', 'travel'], ['scandic', 'travel'], ['ving', 'travel'], ['tui', 'travel'], ['flygbussarna', 'travel'], ['arlanda', 'travel'],
  ['försäkring', 'insurance'], ['if skadeförsäkring', 'insurance'], ['folksam', 'insurance'], ['länsförsäkringar', 'insurance'], ['trygg-hansa', 'insurance'], ['dina försäkringar', 'insurance'], ['gjensidige', 'insurance'],
  ['skatteverket', 'taxes', 'out'], ['skattekonto', 'taxes', 'out'], ['kvarskatt', 'taxes'], ['restskatt', 'taxes'], ['slutskatt', 'taxes', 'out'],
  ['fordonsskatt', 'taxes'], ['fastighetsavgift', 'taxes'], ['fastighetsskatt', 'taxes'], ['preliminärskatt', 'taxes'], ['f-skatt', 'taxes'], ['tax', 'taxes', 'out'],
  ['skatteåterbäring', 'other-income', 'in'], ['återbetalning skatt', 'other-income', 'in'],
  ['avgift', 'fees'], ['årsavgift kort', 'fees'], ['fee', 'fees'],
  ['h&m', 'shopping'], ['zara', 'shopping'], ['ikea', 'shopping'], ['clas ohlson', 'shopping'], ['elgiganten', 'shopping'], ['mediamarkt', 'shopping'], ['webhallen', 'shopping'], ['inet', 'shopping'], ['amazon', 'shopping'], ['zalando', 'shopping'], ['cdon', 'shopping'], ['jula', 'shopping'], ['bauhaus', 'shopping'], ['biltema', 'shopping'], ['åhléns', 'shopping'], ['lindex', 'shopping'], ['kappahl', 'shopping'], ['stadium', 'shopping'], ['xxl', 'shopping'], ['normal', 'shopping'], ['rusta', 'shopping'], ['tradera', 'shopping'], ['klarna', 'shopping'],
  ['uttag', 'cash', 'out'], ['bankomat', 'cash', 'out'], ['atm', 'cash', 'out'],
  ['swish', 'swish'],
  ['avanza', 'savings'], ['nordnet', 'savings'], ['isk', 'savings'], ['fond', 'savings'], ['sparkonto', 'savings'], ['spar', 'savings', 'out'],
  ['överföring', 'transfer'], ['egen överföring', 'transfer'], ['transfer', 'transfer'],
  ['unicef', 'gifts'], ['läkare utan gränser', 'gifts'], ['röda korset', 'gifts'], ['stadsmissionen', 'gifts'],
  ['förskola', 'kids'], ['barnomsorg', 'kids'], ['fritids', 'kids'], ['babyland', 'kids'], ['lekia', 'kids'], ['br leksaker', 'kids'],
];

export const DEFAULT_RULES: Rule[] = SEEDS.map(([pattern, categoryId, direction], i) => ({
  id: `seed-${i}`,
  pattern,
  matchType: 'contains',
  categoryId,
  direction,
}));
