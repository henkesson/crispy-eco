# Crispy Eco 🥨

A private personal-finance app: import your bank statements, see where your money goes, set budgets, find subscriptions, and get concrete suggestions to improve.

**Your data stays in your browser.** No servers, no accounts, no tracking. Transactions are stored in your browser's IndexedDB. Data only leaves when you export a backup or paste a summary into Claude.

## Features

- **Import CSV bank statements.** Delimiters, decimal commas, date formats, preamble lines and column names (Swedish and English) are detected automatically, and you can adjust the mapping before importing. Handles a signed amount column or separate in/out columns, plus an optional balance column. You can re-import overlapping statements: duplicates are skipped, but genuine identical purchases on the same day are kept.
- **Auto-categorization.** About 200 built-in rules for common Swedish and international merchants (ICA, Coop, Willys, SL, Spotify, Vattenfall…). They are accent-insensitive, so `HEMKOP` matches `hemköp`. When you recategorize a transaction, the app offers to create a rule so it is remembered next time.
- **Overview.** Income vs spending per month, savings rate, money left over each month, account balance over time, spending by category and top merchants, for any period. All figures are compared with the previous period.
- **Budgets.** Monthly budgets per category, prefilled from your typical (median) spending. Shows progress, a pace warning, and how your typical month compares with the 50/30/20 guideline.
- **Recurring payments.** Subscriptions and bills are detected automatically (weekly, monthly, quarterly or yearly), with yearly cost, next expected charge and **price-increase alerts**.
- **Insights.** Savings-rate trend, categories growing year over year, spending spikes, small-purchase totals, what a 20% cut would save, emergency-buffer coverage, and more.
- **Enskild firma.** Tag transactions that belong to your sole proprietorship with 🏢 (one at a time, in bulk, or with a rule). They keep their normal category. The Enskild firma page shows yearly costs and income, lets you note what each purchase was for, and exports a CSV for your bookkeeping.
- **Ask Claude.** Your monthly money talk with Claude, using your own Claude account. The app copies the text and opens Claude; you paste it in.
  - **Monthly check-in:** after each import, a review of the month compared with a typical month, with new or pricier subscriptions, budgets, goals and your action plan.
  - **Action plan:** paste Claude's checklist into the app. Actions can be tracked automatically (stay under a spending target, or stop a recurring payment), and next month's check-in reports how it went.
  - **My profile:** your situation and goals (household, savings, loans, the firma), which the bank statement can't show.
  - **Set up Claude:** instructions for a Claude project, so all finance chats share the same context. Paste the project's address and the app opens it directly.
  - **Ask a question:** a longer summary for anything outside the check-in (totals and averages by default; individual transactions only if you tick the box).
- **Savings goals.** Shows how much you need per month to reach each goal, and when you'll reach it at your current pace.
- **Backup and export.** JSON backup/restore and CSV export.

## Mac app

Download **Crispy-Eco.dmg** from the repo's [latest release](https://github.com/henkesson/crispy-eco/releases/tag/latest), open it and drag **Crispy Eco** into Applications. GitHub builds a new version whenever the app code changes.

- **First launch:** the app isn't signed with a paid Apple developer certificate, so macOS asks first. Right-click the app → **Open** → **Open**. On macOS 15 or later, if there's no Open button, go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. You only do this once per version.
- **Your data** is saved as a file in `~/Library/Application Support/com.henkesson.crispyeco/data.json`, with daily snapshots of the last 14 days next to it. Time Machine backs it up. **Settings → Show in Finder** opens the folder.
- **Coming from the browser version:** in the browser version, go to Settings → **Download backup**. Then in the app, go to Settings → **Restore backup**.
- **Updating:** the app checks for new versions when it starts, and every 6 hours while it's open. When one is available, a green banner appears; click **Install and restart**. You can also go to **Settings → Check for updates**. Updates never touch your data.

### One-time setup: in-app updates

Updates are signed, so the app only installs versions built by this repo's GitHub workflow. The signing key is created on your Mac and stored as a GitHub secret. It never goes into the code or a chat.

1. In Terminal (any folder), create the key pair (no password):
   ```bash
   npx @tauri-apps/cli signer generate --ci -w ~/.tauri/crispy-eco.key
   ```
2. Copy the **private** key:
   ```bash
   pbcopy < ~/.tauri/crispy-eco.key
   ```
   On GitHub, open the repo's **Settings → Secrets and variables → Actions → Secrets → New repository secret**. Name it `TAURI_SIGNING_PRIVATE_KEY` and paste the key as its value.
3. Copy the **public** key:
   ```bash
   pbcopy < ~/.tauri/crispy-eco.key.pub
   ```
   On the same page, open the **Variables** tab → **New repository variable**. Name it `TAURI_UPDATER_PUBKEY` and paste the key as its value.
4. Run the build: **Actions → Build Mac app → Run workflow**. Install that version's `.dmg` by hand one last time. Every version after it updates itself.

Keep `~/.tauri/crispy-eco.key` (Time Machine is enough). If it's ever lost, generate a new pair, update both GitHub entries, and reinstall the app by hand once.

## Running in the browser (for development)

**Once:** install [Node.js](https://nodejs.org) (LTS), then download the app in Terminal:

```bash
git clone https://github.com/henkesson/crispy-eco.git
```

**Every time:** in Finder, open the `crispy-eco` folder and double-click **Start Crispy Eco.command**. It:

1. downloads the latest version and shows what's new,
2. installs libraries only when an update needs them,
3. starts the app and opens http://localhost:5173 in your browser.

Keep the Terminal window open while you use the app, and close it to stop. If the app is already running, double-clicking just opens it again.

> **First time only:** macOS may say the file "can't be opened". Right-click it → **Open** → **Open**. To start it from the Dock, drag the file there (onto the right-hand side, next to the bin).

Go to **Import** and drop in your bank's CSV export. Click **Load demo data** to explore with three years of fake transactions first. Use **Settings → Delete all data** to clear it.

Your data is saved in the browser for the address `localhost:5173`. That's why the app always uses that exact port, and why the same browser on the same Mac keeps your data between updates.

### Exporting from your bank

Most internet banks have an export button on the account's transaction list ("Exportera", "Ladda ner", "Export to Excel/CSV"). Pick the longest period available. If you only get an Excel file, open it and save it as CSV.

### Tips for the best results

1. Import everything, from all accounts. Give each account its own name in the import screen.
2. Open **Transactions → Show uncategorized** and assign categories, accepting "Create rule" so it sticks.
3. Mark moves between your own accounts as **Transfers** or **Savings & investments**, so they don't count as spending.
4. Set budgets with the **Budget = typical spend** button, then lower them where you want to improve.
5. Download a backup now and then (Settings). Clearing browser data deletes your history.

## Development

```bash
npm run dev       # start with hot reload (what the start file runs)
npm test          # unit tests (parsing, categorization, analytics)
npm run build     # type-check + production build into dist/
npm run preview   # serve the production build
```

Stack: React + TypeScript + Vite, Recharts for charts and PapaParse for CSV. In the browser, data is stored with idb-keyval. The Mac app is a [Tauri](https://tauri.app) shell (`src-tauri/`) that stores data in a JSON file; `src/lib/platform.ts` holds the few browser/app differences. `npm run app:dev` runs the app window locally (needs Rust); `.github/workflows/mac-app.yml` builds the `.dmg`.

```
src/lib/importer.ts    CSV parsing, column detection, de-duplication
src/lib/categorize.ts  rule engine, merchant-name normalization
src/lib/analytics.ts   monthly summaries, recurring detection, insights
src/lib/defaults.ts    default categories and rules
src/lib/store.tsx      app state (saved via src/lib/platform.ts)
src-tauri/             native Mac app shell (Rust)
src/pages/             one file per screen
```

### Hosting

`.github/workflows/pages.yml` can deploy the app to GitHub Pages. It only runs when you start it by hand. GitHub Pages needs a **public** repo, or a paid plan for private repos. To use it, go to the repo's **Settings → Pages → Source: GitHub Actions**, then open **Actions → Deploy to GitHub Pages → Run workflow**. Only the app code is published. Your data still lives only in the browser you use.

> ⚠️ Never commit your bank statements. `.gitignore` already excludes `*.csv`, `*.xlsx` and backup files.
