#!/bin/sh
set -eu
ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
VERSION="${MARKETING_VERSION:-1.0.0}"
BUILD="${BUILD_NUMBER:-1}"
TEAM="L85AF3V872"
PROFILE="${MAS_PROFILE:-Peakdial Mac App Store}"
UNSIGNED="${MAS_UNSIGNED:-0}"
MAS_MIN_MACOS="${MAS_MIN_MACOS:-13.0}"
export MAS_MIN_MACOS
OUT="$ROOT/build/mas"
ARCHIVE="$OUT/Peakdial.xcarchive"
rm -rf "$OUT"
mkdir -p "$OUT"

set -- ARCHS="arm64 x86_64" ONLY_ACTIVE_ARCH=NO \
  MARKETING_VERSION="$VERSION" CURRENT_PROJECT_VERSION="$BUILD" \
  MAS_PROVISIONING_PROFILE="$PROFILE"
if [ "$UNSIGNED" = "1" ]; then
  set -- "$@" CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY=
fi

xcodebuild archive \
  -project Peakdial.xcodeproj \
  -scheme Peakdial-MAS \
  -configuration MAS \
  -destination "generic/platform=macOS" \
  -derivedDataPath "$OUT/DerivedData" \
  -archivePath "$ARCHIVE" \
  "$@"

APP="$ARCHIVE/Products/Applications/Peakdial.app"
if [ "$UNSIGNED" = "1" ]; then
  MAS_ENTITLEMENTS_ONLY_FILE=1 sh "$ROOT/scripts/check-mas.sh" "$APP"
  echo "Built unsigned MAS archive $ARCHIVE ($VERSION build $BUILD)."
  exit 0
fi

codesign --verify --strict --verbose=2 "$APP"
sh "$ROOT/scripts/check-mas.sh" "$APP"

cat > "$OUT/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>export</string>
  <key>teamID</key><string>$TEAM</string>
  <key>signingStyle</key><string>manual</string>
  <key>signingCertificate</key><string>Apple Distribution</string>
  <key>installerSigningCertificate</key><string>3rd Party Mac Developer Installer</string>
  <key>provisioningProfiles</key>
  <dict><key>com.johnmathews.peakdial</key><string>$PROFILE</string></dict>
  <key>uploadSymbols</key><true/>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict>
</plist>
PLIST

xcodebuild -exportArchive \
  -archivePath "$ARCHIVE" \
  -exportPath "$OUT/export" \
  -exportOptionsPlist "$OUT/ExportOptions.plist"

PKG="$(ls "$OUT"/export/*.pkg | head -n 1)"
pkgutil --check-signature "$PKG"
EXPORTED="$OUT/export/expanded"
rm -rf "$EXPORTED"; pkgutil --expand-full "$PKG" "$EXPORTED"
EXP_APP="$(find "$EXPORTED" -maxdepth 3 -name 'Peakdial.app' -type d | head -n 1)"
[ -n "$EXP_APP" ] && sh "$ROOT/scripts/check-mas.sh" "$EXP_APP"
rm -rf "$EXPORTED"
echo "Built $PKG ($VERSION build $BUILD)"
