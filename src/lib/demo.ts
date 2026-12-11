/**
 * Generates a realistic fake Swedish bank export (semicolon CSV, decimal comma, preamble line,
 * newest first, with running balance) covering ~3 years. Used for "Try with demo data" and tests.
 */
export function generateDemoCsv(endDate = new Date(), years = 3, seed = 42): string {
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const between = (a: number, b: number) => Math.round((a + rnd() * (b - a)) * 100) / 100;

  const rows: { date: string; text: string; amount: number }[] = [];
  const start = new Date(endDate);
  start.setFullYear(start.getFullYear() - years);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const yymmdd = (d: Date) => iso(d).slice(2).replace(/-/g, '');

  for (let d = new Date(start); d <= endDate; d.setDate(d.getDate() + 1)) {
    const day = d.getDate();
    const yearIdx = d.getFullYear() - start.getFullYear();
    const card = (name: string, amt: number) => rows.push({ date: iso(d), text: `KORTKÖP ${yymmdd(d)} ${name}`, amount: -amt });
    if (day === 25) rows.push({ date: iso(d), text: 'LÖN ACME AB', amount: 32000 + yearIdx * 1200 + (d.getMonth() === 5 ? 9000 : 0) });
    if (day === 27) rows.push({ date: iso(d), text: 'BRF EKBACKEN 1234', amount: -4850 - yearIdx * 150 });
    if (day === 28) rows.push({ date: iso(d), text: 'ÖVERFÖRING SPARKONTO', amount: -3000 });
    if (day === 28) rows.push({ date: iso(d), text: 'SBAB BOLÅN RÄNTA', amount: -between(5200, 5600) });
    if (day === 2) rows.push({ date: iso(d), text: 'AUTOGIRO TELIA SVERIGE', amount: -449 });
    if (day === 3) rows.push({ date: iso(d), text: 'KORTKÖP SPOTIFY P1A2B3', amount: yearIdx < 2 ? -119 : -139 });
    if (day === 5) rows.push({ date: iso(d), text: 'KORTKÖP NETFLIX.COM', amount: -149 });
    if (day === 12 && yearIdx >= 1) rows.push({ date: iso(d), text: 'KORTKÖP HBO MAX', amount: -109 });
    if (day === 15) rows.push({ date: iso(d), text: 'AUTOGIRO SATS SVERIGE', amount: -549 });
    if (day === 20) rows.push({ date: iso(d), text: 'E-FAKTURA VATTENFALL', amount: -between(300, 1400) });
    if (day === 1 && d.getMonth() === 0) rows.push({ date: iso(d), text: 'FOLKSAM HEMFÖRSÄKRING', amount: -2160 });
    if (day === 10) rows.push({ date: iso(d), text: 'SL ACCESS', amount: -970 });
    if (rnd() < 0.35) card(pick(['ICA NARA SODERMALM', 'WILLYS HORNSTULL', 'COOP KONSUM', 'HEMKOP', 'LIDL']), between(80, 950));
    if (rnd() < 0.18 + yearIdx * 0.06) card(pick(['ESPRESSO HOUSE', 'PRESSBYRAN', 'MAX HAMBURGARE', 'RESTAURANG PELIKAN', 'SUSHI YAMA', 'FOODORA']), between(45, 520));
    if (rnd() < 0.06) card(pick(['H&M', 'IKEA KUNGENS KURVA', 'CLAS OHLSON', 'ELGIGANTEN', 'APOTEKET HJARTAT']), between(99, 2400));
    if (rnd() < 0.05) rows.push({ date: iso(d), text: `SWISH ${pick(['ANNA K', 'ERIK L', 'MAMMA'])}`, amount: -between(50, 600) });
    if (rnd() < 0.015) rows.push({ date: iso(d), text: 'SWISH FRÅN JOHAN', amount: between(100, 400) });
    if (rnd() < 0.03) card(pick(['SYSTEMBOLAGET', 'FILMSTADEN', 'STEAM GAMES']), between(150, 700));
    if (rnd() < 0.04) card(pick(['CIRCLE K', 'PREEM', 'EASYPARK']), between(60, 800));
    if (rnd() < 0.008) card(pick(['SAS', 'AIRBNB', 'BOOKING.COM']), between(1500, 7000));
    if (rnd() < 0.01) card('OKAND BUTIK', between(50, 900));
  }
  // newest first with running balance, like most Swedish banks
  let balance = 15000;
  const withBal = rows.map((r) => { balance += r.amount; return { ...r, balance }; });
  const fmt = (n: number) => n.toFixed(2).replace('.', ',');
  const lines = ['* Transaktioner Period 2023-01-01 – 2025-12-31 Skapad 2026-01-01', 'Radnr;Clnr;Kontonr;Produkt;Valuta;Bokföringsdag;Transaktionsdag;Valutadag;Referens;Beskrivning;Belopp;Bokfört saldo'];
  withBal.reverse().forEach((r, i) => {
    lines.push([i + 1, 8327, '123 456 789-0', 'Privatkonto', 'SEK', r.date, r.date, r.date, '', r.text, fmt(r.amount), fmt(r.balance)].join(';'));
  });
  return lines.join('\n');
}
