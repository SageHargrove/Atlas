#!/usr/bin/env bash
# Lets Atlas read your private GitHub repos, so Projects can show how far along they are.
# Run it on the server:
#
#   sudo bash /home/ubuntu/cache-app/github-token.sh
#
# A read-only token covers one owner (you, or one organization), so it asks for a
# token for each. What you paste doesn't show on the screen, and goes nowhere but
# the .env file here. Run it again to add another or to swap an old one.
set -euo pipefail

APP="${ATLAS_APP_DIR:-/home/ubuntu/cache-app}"
SVC="${ATLAS_SERVICE:-cache}"
ENV="$APP/.env"
[ -f "$ENV" ] || { echo "No .env file in $APP." >&2; exit 1; }

had() { sed -n "s/^$1=//p" "$ENV" | tail -1 | tr -d "\"' \r"; }
USER_NOW="$(had GITHUB_TOKEN_USER)"
ALL="$(had GITHUB_TOKEN)"

read -rp "Your Atlas username${USER_NOW:+ [$USER_NOW]}: " NAME
NAME="${NAME:-$USER_NOW}"
[ -n "$NAME" ] || { echo "It needs your Atlas username. Nothing was changed." >&2; exit 1; }

ADDED=0
while true; do
  echo
  read -rp "GitHub name the token is for (Enter when done): " OWNER
  [ -n "$OWNER" ] || break
  [[ "$OWNER" =~ ^[A-Za-z0-9][A-Za-z0-9-]*$ ]] || { echo "That isn't a GitHub name."; continue; }
  read -rsp "Paste the token, then press Enter (nothing will show): " TOKEN
  echo
  [[ "$TOKEN" =~ ^[A-Za-z0-9_]{20,}$ ]] || { echo "That doesn't look like a token. Skipped."; continue; }
  # the token goes in by the side door, so it never shows in the list of running programs
  if ! SEES="$(printf 'header = "Authorization: Bearer %s"\n' "$TOKEN" | curl -fsS -K - "https://api.github.com/user/repos?visibility=private&per_page=100")"; then
    echo "GitHub didn't accept that token. Skipped."; continue
  fi
  N="$(grep -oi "\"full_name\": *\"$OWNER/" <<<"$SEES" | wc -l || true)"
  if [ "$N" = 0 ]; then echo "Works, but it can't see any private repos for $OWNER. Saved anyway."; else echo "Works. Private repos it can see for $OWNER: $N"; fi
  REST="$(tr ',' '\n' <<<"$ALL" | grep -vi "^$OWNER:" | grep -v '^$' | paste -sd, - || true)"
  ALL="${REST:+$REST,}$OWNER:$TOKEN"
  ADDED=$((ADDED + 1))
done
[ "$ADDED" -gt 0 ] || { echo "Nothing was changed."; exit 0; }

# written back into the same file, so it keeps its owner and stays private
NEW="$(grep -v '^GITHUB_TOKEN\(_USER\)\?=' "$ENV" || true)"
printf '%s\nGITHUB_TOKEN=%s\nGITHUB_TOKEN_USER=%s\n' "$NEW" "$ALL" "$NAME" > "$ENV"
systemctl restart "$SVC"
sleep 2
systemctl is-active --quiet "$SVC" && echo && echo "DONE. Open Projects in Atlas." || { echo "Atlas didn't start again. Check: journalctl -u $SVC -n 30" >&2; exit 1; }
