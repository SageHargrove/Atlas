#!/usr/bin/env bash
# Makes the server follow GitHub, the way an app updates itself. Run once on the VM:
#
#   sudo bash /home/ubuntu/cache-app/auto-update.sh install
#
# After that a push to main is live within ten minutes, on every device.
# It polls GitHub from the VM, so it uses no Actions minutes.
# Undo with: sudo bash auto-update.sh remove
#
# If the repo is private, give the VM a key that can only read this one repo: make
# a fine-grained token on GitHub (Contents: read-only, only this repository), then
#   sudo bash auto-update.sh token
# and paste it. It is kept in a file only root can read.
set -euo pipefail
APP="${ATLAS_APP_DIR:-/home/ubuntu/cache-app}"
STATE=/var/lib/atlas-update
REPO="${ATLAS_REPO:-SageHargrove/Atlas}"
API="https://api.github.com/repos/$REPO/commits/main"

KEY="${ATLAS_TOKEN_FILE:-/etc/atlas-update.token}"

# ask GitHub, with the key if there is one. It goes in on stdin, so it never
# shows up in the list of running programs
gh() {
  if [ -s "$KEY" ]; then printf 'header = "Authorization: Bearer %s"\n' "$(cat "$KEY")" | curl -fsSL -K - "$@"
  else curl -fsSL "$@"; fi
}

case "${1:-check}" in
  token)
    [ "$(id -u)" = 0 ] || { echo "Run it with sudo."; exit 1; }
    read -rsp "Paste the token: " t < /dev/tty; echo
    [ -n "$t" ] || { echo "Nothing pasted."; exit 1; }
    (umask 077; printf '%s' "$t" > "$KEY")
    gh -o /dev/null "$API" && echo "GitHub knows it. Private or public, updates keep working." || { rm -f "$KEY"; echo "GitHub didn't take that one, so it wasn't kept."; exit 1; } ;;
  install)
    [ "$(id -u)" = 0 ] || { echo "Run it with sudo."; exit 1; }
    install -d -m 755 "$STATE"
    # a root-owned copy, so nothing that can write to the app folder can change what root runs
    install -m 755 "$0" /usr/local/sbin/atlas-auto-update
    printf '[Unit]\nDescription=Update Atlas from GitHub\n[Service]\nType=oneshot\nEnvironment=ATLAS_APP_DIR=%s\nEnvironment=ATLAS_SERVICE=%s\nEnvironment=ATLAS_REPO=%s\nExecStart=/usr/local/sbin/atlas-auto-update check\n' "$APP" "${ATLAS_SERVICE:-cache}" "$REPO" > /etc/systemd/system/atlas-update.service
    printf '[Unit]\nDescription=Check for Atlas updates\n[Timer]\nOnBootSec=3min\nOnUnitActiveSec=10min\n[Install]\nWantedBy=timers.target\n' > /etc/systemd/system/atlas-update.timer
    systemctl daemon-reload && systemctl enable --now atlas-update.timer
    echo "Atlas now updates itself from GitHub every 10 minutes." ;;
  remove)
    systemctl disable --now atlas-update.timer || true
    rm -f /etc/systemd/system/atlas-update.service /etc/systemd/system/atlas-update.timer /usr/local/sbin/atlas-auto-update
    systemctl daemon-reload; echo "Automatic updates are off." ;;
  check)
    new="$(gh -H 'Accept: application/vnd.github.sha' "$API")"
    [[ "$new" =~ ^[0-9a-f]{40}$ ]] || { echo "Unexpected answer from GitHub"; exit 1; }
    [ "$new" = "$(cat "$STATE/live" 2>/dev/null || true)" ] && exit 0
    script="$(mktemp)"; trap 'rm -f "$script"' EXIT
    gh -H 'Accept: application/vnd.github.raw' "https://api.github.com/repos/$REPO/contents/update.sh?ref=$new" -o "$script"
    # fetched here, because the build runs as the app's owner and has no business with the key
    if [ -s "$KEY" ]; then
      ball="$(mktemp)"; chmod 644 "$ball"; trap 'rm -f "$script" "$ball"' EXIT
      gh "https://api.github.com/repos/$REPO/tarball/$new" -o "$ball"
      ATLAS_TARBALL="file://$ball" bash "$script"
    else
      bash "$script"
    fi
    echo "$new" > "$STATE/live"   # only after the build and restart both worked
    ;;
esac
