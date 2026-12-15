#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

if [ -f "$HOME/.appstoreconnect/race-asc.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$HOME/.appstoreconnect/race-asc.env"
  set +a
fi

export ASC_BYPASS_KEYCHAIN="${ASC_BYPASS_KEYCHAIN:-1}"
if [ -n "${ASC_KEY_PATH:-}" ]; then
  export ASC_PRIVATE_KEY_PATH="$ASC_KEY_PATH"
fi

BUNDLE_ID="com.johnmathews.peakdial"
TEAM_ID="L85AF3V872"
VERSION="${MARKETING_VERSION:-1.0.0}"
BUILD_NUM="${BUILD_NUMBER:-1}"
MARKETING_URL="https://peakdial.vercel.app"
SUPPORT_URL="https://peakdial.vercel.app/support.html"
PRIVACY_URL="https://peakdial.vercel.app/privacy.html"
BUILD_OUT="$ROOT/build/asc"
mkdir -p "$BUILD_OUT"

echo "1) Verifying Bundle ID & Provisioning Profiles..."
if ! asc bundle-ids list --identifier "$BUNDLE_ID" --output json | grep -q "\"$BUNDLE_ID\""; then
  asc bundle-ids create --identifier "$BUNDLE_ID" --name "Peakdial" --platform UNIVERSAL >/dev/null
fi

echo "2) Looking up App Store Connect app record for $BUNDLE_ID..."
APP_ID="$(asc apps list --bundle-id "$BUNDLE_ID" --output json | python3 -c 'import json,sys; d=json.load(sys.stdin).get("data",[]); print(d[0]["id"] if d else "")')"
if [ -z "$APP_ID" ]; then
  echo "Creating Peakdial app record via ASC Web session..."
  echo "(If prompted or unauthenticated, run: asc web auth login --apple-id <your-apple-id>)"
  asc web apps create --name "Peakdial" --bundle-id "$BUNDLE_ID" --sku "peakdial-001"
  APP_ID="$(asc apps list --bundle-id "$BUNDLE_ID" --output json | python3 -c 'import json,sys; d=json.load(sys.stdin).get("data",[]); print(d[0]["id"] if d else "")')"
fi

if [ -z "$APP_ID" ]; then
  echo "ERROR: Could not find or create App ID for $BUNDLE_ID"
  exit 1
fi
echo "Using APP_ID=$APP_ID"

echo "3) Setting Free ($0.00) pricing & global availability..."
TODAY="$(date +%Y-%m-%d)"
asc pricing schedule create --app "$APP_ID" --free --base-territory USA --start-date "$TODAY" || true
asc pricing availability create --app "$APP_ID" --all-territories --available true --available-in-new-territories true || true

echo "4) Unlocking login keychain if interactive and archiving macOS (Universal MAS)..."
if [ -t 0 ]; then
  security unlock-keychain "$HOME/Library/Keychains/login.keychain-db" || true
fi

cat > "$BUILD_OUT/ExportOptions-macOS.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>app-store-connect</string>
  <key>teamID</key>
  <string>$TEAM_ID</string>
  <key>signingStyle</key>
  <string>manual</string>
  <key>provisioningProfiles</key>
  <dict>
    <key>$BUNDLE_ID</key>
    <string>Peakdial Mac App Store</string>
  </dict>
</dict>
</plist>
EOF

cat > "$BUILD_OUT/ExportOptions-iOS.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>app-store-connect</string>
  <key>teamID</key>
  <string>$TEAM_ID</string>
  <key>signingStyle</key>
  <string>manual</string>
  <key>provisioningProfiles</key>
  <dict>
    <key>$BUNDLE_ID</key>
    <string>Peakdial App Store iOS</string>
  </dict>
</dict>
</plist>
EOF

cd "$ROOT/macos"
MARKETING_VERSION="$VERSION" BUILD_NUMBER="$BUILD_NUM" MAS_PROVISIONING_PROFILE="Peakdial Mac App Store" sh scripts/build-mas.sh
xcodebuild -exportArchive \
  -archivePath "$ROOT/macos/build/mas/Peakdial.xcarchive" \
  -exportOptionsPlist "$BUILD_OUT/ExportOptions-macOS.plist" \
  -exportPath "$BUILD_OUT/macos-export" \
  -allowProvisioningUpdates

MAC_PKG="$(find "$BUILD_OUT/macos-export" -name "*.pkg" | head -n 1)"
echo "Exported macOS PKG: $MAC_PKG"

echo "5) Archiving & exporting iOS (.ipa)..."
cd "$ROOT/ios"
xcodebuild -workspace ios/Peakdial.xcworkspace \
  -scheme Peakdial \
  -configuration Release \
  -destination "generic/platform=iOS" \
  -derivedDataPath "$BUILD_OUT/ios-derived" \
  -archivePath "$BUILD_OUT/Peakdial-iOS.xcarchive" \
  ARCHS=arm64 \
  MARKETING_VERSION="$VERSION" \
  CURRENT_PROJECT_VERSION="$BUILD_NUM" \
  CODE_SIGN_STYLE=Manual \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  PROVISIONING_PROFILE_SPECIFIER="Peakdial App Store iOS" \
  CODE_SIGN_IDENTITY="Apple Distribution" \
  archive

xcodebuild -exportArchive \
  -archivePath "$BUILD_OUT/Peakdial-iOS.xcarchive" \
  -exportOptionsPlist "$BUILD_OUT/ExportOptions-iOS.plist" \
  -exportPath "$BUILD_OUT/ios-export" \
  -allowProvisioningUpdates

IOS_IPA="$(find "$BUILD_OUT/ios-export" -name "*.ipa" | head -n 1)"
echo "Exported iOS IPA: $IOS_IPA"

echo "6) Updating metadata & uploading builds to App Store Connect..."
META_DIR="$BUILD_OUT/metadata"
mkdir -p "$META_DIR/en-US"
cat > "$META_DIR/en-US/name.txt" <<EOF
Peakdial
EOF
cat > "$META_DIR/en-US/subtitle.txt" <<EOF
CPU, RAM & SSD Performance HUD
EOF
cat > "$META_DIR/en-US/keywords.txt" <<EOF
cpu,memory,ram,ssd,disk,monitor,speedometer,benchmark,hud,telemetry,performance,mac
EOF
cat > "$META_DIR/en-US/description.txt" <<EOF
Peakdial measures real CPU headroom, memory pressure, disk I/O, SSD capacity, and a live 1-to-100 overall system score across four crisp gauges: Peak, Good, Busy, and Slow.

- Live telemetry: native kernel CPU tick deltas, memory usage, thermal state, and storage stats.
- Burst benchmark: test single-thread compute speed, memory bandwidth, and uncached storage read/write speeds on demand.
- Minimal instrument design: four analog dials sit cleanly in your dock or companion view and expand smoothly on click.
- Zero accounts, zero analytics, 100% free.
EOF
echo "$MARKETING_URL" > "$META_DIR/en-US/marketing_url.txt"
echo "$SUPPORT_URL" > "$META_DIR/en-US/support_url.txt"
echo "$PRIVACY_URL" > "$META_DIR/en-US/privacy_url.txt"

SUBMIT_FLAGS=""
if [ "${SUBMIT:-0}" = "1" ]; then
  SUBMIT_FLAGS="--submit --confirm"
fi

# shellcheck disable=SC2086
asc publish appstore --app "$APP_ID" --pkg "$MAC_PKG" --platform MAC_OS --version "$VERSION" --wait $SUBMIT_FLAGS
# shellcheck disable=SC2086
asc publish appstore --app "$APP_ID" --ipa "$IOS_IPA" --platform IOS --version "$VERSION" --wait $SUBMIT_FLAGS

echo "7) Ready! Review metadata & screenshots in App Store Connect:"
echo "   Mac screenshots directory: $ROOT/brand/Mac-Store"
echo "   iOS screenshots directory: $ROOT/brand/iPhone-Concepts"
echo "   Privacy URL: $PRIVACY_URL"
echo "   Support URL: $SUPPORT_URL"
echo "   Open: https://appstoreconnect.apple.com/apps/$APP_ID"
