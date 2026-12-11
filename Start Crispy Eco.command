#!/bin/bash
# Double-click this file in Finder to update and start Crispy Eco.
# It downloads the latest version, installs new libraries only when needed,
# starts the app and opens it in your browser. Close the window to stop the app.

cd "$(dirname "$0")" || exit 1
say() { printf '\n\033[1m%s\033[0m\n' "$1"; }
fail() { printf '\n\033[31m%s\033[0m\n' "$1"; read -rp "Press Enter to close…"; exit 1; }

command -v node >/dev/null || fail "Node.js is not installed. Get the LTS version from https://nodejs.org and try again."
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ] || fail "Node.js $(node -v) is too old. Install the LTS version from https://nodejs.org."

# Already running? Just open it.
if curl -s -o /dev/null http://localhost:5173; then
  say "Crispy Eco is already running — opening it."
  open http://localhost:5173
  exit 0
fi

say "Checking for updates…"
before=$(git rev-parse HEAD 2>/dev/null)
if git pull --ff-only --quiet; then
  after=$(git rev-parse HEAD)
  if [ "$before" != "$after" ]; then
    echo "Updated. What's new:"
    git log --format='  • %s' "$before..$after"
  else
    echo "You have the latest version."
  fi
else
  echo "Couldn't download updates (offline, or files changed here). Starting the version you have."
fi

# Install libraries on first run, or when the list of libraries changed.
lock_hash=$(shasum package-lock.json | cut -d' ' -f1)
if [ ! -d node_modules ] || [ "$(cat node_modules/.lock-hash 2>/dev/null)" != "$lock_hash" ]; then
  say "Installing libraries (only needed after some updates)…"
  npm install --no-audit --no-fund || fail "Installing libraries failed — see the messages above."
  echo "$lock_hash" > node_modules/.lock-hash
fi

say "Starting Crispy Eco at http://localhost:5173 — keep this window open while you use it."
npm run dev
