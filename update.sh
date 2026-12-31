#!/usr/bin/env bash
# Atlas one-line updater for the VM:
#
#   curl -fsSL https://raw.githubusercontent.com/SageHargrove/Atlas/main/update.sh | sudo bash
#
# Fetches main from GitHub, puts it over the app folder, builds, and restarts. The
# settings (.env), node_modules and the data are never touched. Safe to run any time.
# A copy of your own? Set ATLAS_REPO=you/Atlas.
set -euo pipefail

APP="${ATLAS_APP_DIR:-/home/ubuntu/cache-app}"
SVC="${ATLAS_SERVICE:-cache}"
REPO="${ATLAS_REPO:-SageHargrove/Atlas}"
TARBALL_URL="${ATLAS_TARBALL:-https://github.com/$REPO/archive/refs/heads/main.tar.gz}"

[ -d "$APP" ] || { echo "No app directory at $APP, set ATLAS_APP_DIR if it lives elsewhere." >&2; exit 1; }

fetch_and_build() {
  set -euo pipefail
  new="$(mktemp -d)"
  trap 'rm -rf "$new"' EXIT
  curl -fsSL "$2" | tar xz -C "$new" --strip-components=1
  [ -f "$new/server/index.js" ] || { echo "That download isn't Atlas. Nothing was changed." >&2; exit 1; }
  cd "$1"
  # code that isn't in the new version goes away. Only folders that hold nothing but code,
  # and in server/ only the scripts, because data can live there
  rm -rf client/new client/src client/app client/rules client/public demo docs test scripts server/atlas
  rm -f server/*.js SETUP.md
  cp -R "$new/." .
  npm install --no-audit --no-fund
  npm run build
}

OWNER_USER="$(stat -c %U "$APP")"
if [ "$(id -u)" = 0 ] && [ "$OWNER_USER" != root ]; then
  # root (sudo bash, or Oracle Run Command): build as the app's owner so the
  # working tree does not end up root-owned, then restart directly
  sudo -u "$OWNER_USER" -H bash -c "$(declare -f fetch_and_build); fetch_and_build '$APP' '$TARBALL_URL'"
  systemctl restart "$SVC"
else
  (fetch_and_build "$APP" "$TARBALL_URL")
  sudo systemctl restart "$SVC"
fi

echo "Atlas updated and restarted ($(date -u +%FT%TZ))."
