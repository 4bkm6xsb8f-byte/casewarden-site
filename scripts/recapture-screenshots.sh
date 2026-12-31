#!/bin/zsh
# Recaptures the three Mac screenshots the site uses.
#
# Run it from the site repo:   zsh scripts/recapture-screenshots.sh
#
# It launches the app three times against a throwaway store, once per section, and asks you to
# click the window each time. `screencapture -w` is used deliberately rather than a window id:
# selecting by id needs Screen Recording permission for whatever process drives the shell, and an
# agent's shell does not have it. Clicking is three seconds of work and needs no permissions at all.
#
# Why these screenshots exist as a script: on 30 December 2026 a ship check found all three still
# showing "Case files you can stand behind", a claim retired on the 30th and guarded in the app by
# LegalWordingConsistencyTests. That guard walks .swift files in one repository. It cannot see
# another repository and it cannot see pixels, so the retired claim stayed published for twelve
# days. Captured images go stale silently; a recipe that is one command makes fixing that cheap.
set -euo pipefail

APP_REPO="${APP_REPO:-$HOME/Developer/CaseWarden}"
SITE_IMG="$(cd "$(dirname "$0")/.." && pwd)/img"
STORE=/tmp/cw-shots

# The app honours CASEWARDEN_SEED_DEMO only in a DEBUG build; a release build silently starts empty.
echo "Building a debug app (the demo seed is compiled out of release)…"
( cd "$APP_REPO" && bash Scripts/make-app.sh debug >/dev/null 2>&1 )

shoot() {
  local section="$1" out="$2"
  pkill -f 'CaseWarden.app' 2>/dev/null || true
  sleep 2
  rm -rf "$STORE"
  # A separate Keychain service is the non-obvious part: with the default one the app hangs at
  # launch with no window whenever a real store exists on the machine, blocked reading an item
  # whose access control belongs to a differently-signed build, and prints nothing.
  open -n "$APP_REPO/dist/CaseWarden.app" \
    --env CASEWARDEN_STORE_DIR="$STORE" \
    --env CASEWARDEN_KEYCHAIN_SERVICE=studio.fhdevelopment.casewarden.shots \
    --env CASEWARDEN_NO_LOCK=1 --env CASEWARDEN_SEED_DEMO=1 \
    --env CASEWARDEN_OPEN_FIRST_CASE=1 --env CASEWARDEN_SECTION="$section"
  sleep 12
  echo
  echo "  → Click the CaseWarden window to capture the '$section' view."
  screencapture -o -w "/tmp/shot-$section.png"
  # Stored at twice display size for retina. The slot is 624x390, so the file is 1248x780; the
  # window is 1280x800 points, the same 1.6 ratio, so this scales without distorting anything.
  sips -z 780 1248 "/tmp/shot-$section.png" --out "$SITE_IMG/$out" >/dev/null
  rm -f "/tmp/shot-$section.png"
  echo "  ✓ $SITE_IMG/$out"
}

shoot timeline mac-timeline.jpg
shoot report   mac-report.jpg
shoot billing  mac-billing.jpg

pkill -f 'CaseWarden.app' 2>/dev/null || true
rm -rf "$STORE"
echo
echo "Done. Check each one shows 'Evidence the other side can check' in the sidebar, then commit."
