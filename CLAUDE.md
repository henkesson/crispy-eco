# Crispy Eco — notes for Claude

Private personal-finance app for one user in Sweden (SEK, Swedish banks, an enskild firma). React + TypeScript + Vite UI; shipped as a native Mac app via Tauri (`src-tauri/`). The UI also runs in a plain browser (`npm run dev`) for development.

## Ground rules
- The user's financial data must never enter the repo, logs, tests or commits. Tests use `src/lib/demo.ts` (fake data). `.gitignore` excludes CSV/XLSX/backups.
- Data lives on the user's machine only: `~/Library/Application Support/com.henkesson.crispyeco/data.json` in the app, IndexedDB in the browser. Saved data from older versions must keep loading: add a step to `MIGRATIONS` in `src/lib/store.tsx` when you add default categories/rules or change the data shape.
- Browser vs. app differences go in `src/lib/platform.ts`. Don't use `window.open` or `<a download>` directly (they don't work in the app window).
- Use plain, non-technical language with the user.

## Layout
- `src/lib/importer.ts` CSV parsing and column detection, `categorize.ts` rules and tags, `analytics.ts` summaries/recurring/insights, `summary.ts` the Ask Claude export, `advisor.ts` the monthly check-in, profile, action tracking and Claude project instructions, `defaults.ts` categories and built-in rules.
- `src/pages/*` one file per screen; routes are in `src/App.tsx`. The Ask Claude tabs are in `src/pages/advisor/` (tab chosen with `#/ask?tab=checkin|ask|plan|profile|setup`).
- The check-in asks Claude to end with a `- [ ]` checklist; `parseActions` reads that back. Keep the two in sync.
- `src-tauri/src/lib.rs` native commands (load/save the data file with daily snapshots, write exports).

## Checking a change
- `npm test` (vitest) and `npx tsc -p .` must pass. Add tests in `src/lib/__tests__/` for logic changes.
- For UI changes, `npm run build && npx vite preview`, then drive it with Playwright (Import → "Load demo data" → Import) and look at screenshots.
- The native shell can be tested on Linux: `npx tauri build --debug --no-bundle`, then drive it with `tauri-driver` + `WebKitWebDriver` under `Xvfb`.

## Releasing
- Pushing app code to `main` triggers `.github/workflows/mac-app.yml`. It builds a universal `.dmg` on macOS, sets the version to `0.2.<run number>`, and replaces the `latest` GitHub release (assets: `Crispy-Eco.dmg`, `Crispy-Eco.app.tar.gz`, `latest.json`).
- The installed app reads `releases/download/latest/latest.json` and updates itself. Updates are signed with the `TAURI_SIGNING_PRIVATE_KEY` secret; the public key is the `TAURI_UPDATER_PUBKEY` repo variable, which the workflow injects into `tauri.conf.json`. Never commit either key.
- Commit messages become the "What's new" text in the app's update banner, so write the first line for the user.
