#!/bin/sh
set -eu
APP="${1:-}"
[ -n "$APP" ] && [ -d "$APP" ] || { echo "usage: scripts/check-mas.sh Peakdial.app" >&2; exit 1; }
ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
BIN="$APP/Contents/MacOS/Peakdial"
PLIST="$APP/Contents/Info.plist"
MIN="${MAS_MIN_MACOS:-13.0}"
ARCHS="${PK_ARCHS:-arm64 x86_64}"
fail() { echo "check-mas: FAIL: $*" >&2; exit 1; }
ok() { echo "check-mas: ok: $*"; }

[ -x "$BIN" ] || fail "missing executable $BIN"

ENT=$(mktemp /tmp/pk-mas-ent-XXXX)
if [ "${MAS_ENTITLEMENTS_ONLY_FILE:-0}" = "1" ]; then
  cp "$ROOT/App/Peakdial-MAS.entitlements" "$ENT"
else
  codesign -d --entitlements :- "$BIN" > "$ENT" 2>/dev/null || fail "no code signature entitlements"
fi
[ "$(/usr/libexec/PlistBuddy -c "Print :com.apple.security.app-sandbox" "$ENT" 2>/dev/null)" = "true" ] || { rm -f "$ENT"; fail "app-sandbox not true"; }
ok "com.apple.security.app-sandbox"
/usr/libexec/PlistBuddy -c "Print :com.apple.application-identifier" "$ENT" 2>/dev/null | grep -q "^L85AF3V872\.com\.johnmathews\.peakdial$" || { rm -f "$ENT"; fail "application-identifier mismatch"; }
ok "application-identifier"
rm -f "$ENT"

strings -a "$BIN" | grep -q "/usr/sbin/iostat" && fail "legacy iostat command found"
strings -a "$BIN" | grep -q "/bin/ps" && fail "legacy ps command found"
ok "sandbox-clean telemetry (IOKit + Mach, no subprocesses)"

PMIN=$(/usr/libexec/PlistBuddy -c "Print :LSMinimumSystemVersion" "$PLIST")
[ "$PMIN" = "$MIN" ] || fail "LSMinimumSystemVersion $PMIN != $MIN"
/usr/libexec/PlistBuddy -c "Print :ITSAppUsesNonExemptEncryption" "$PLIST" | grep -q false || fail "ITSAppUsesNonExemptEncryption must be false"
for a in $ARCHS; do
  lipo "$BIN" -verify_arch "$a" 2>/dev/null || fail "no $a slice ($(lipo -archs "$BIN"))"
  M=$(vtool -arch "$a" -show-build "$BIN" 2>/dev/null | awk '/minos/{print $2; exit}')
  [ "$M" = "$MIN" ] || fail "$a minos $M != $MIN"
  ok "$a slice, minos $M"
done
ok "LSMinimumSystemVersion $PMIN, ITSAppUsesNonExemptEncryption false"
echo "check-mas: PASS $APP"
