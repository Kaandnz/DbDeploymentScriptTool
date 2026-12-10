#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
RID="${1:-osx-arm64}"
APP_NAME="Geçiş Notları"
APP_BUNDLE="$ROOT_DIR/dist/${APP_NAME}.app"
PUBLISH_DIR="$ROOT_DIR/dist/.mac-publish-${RID}"

echo "==> 1/3 Frontend derleniyor..."
npm --prefix "$ROOT_DIR/frontend" run build

if [ ! -f "$ROOT_DIR/backend/Assets/AppIcon.icns" ]; then
  echo "==> İkonlar üretiliyor..."
  "$ROOT_DIR/scripts/generate-icons.sh"
fi

echo "==> 2/3 .NET (${RID}) self-contained publish alınıyor..."
rm -rf "$PUBLISH_DIR" "$APP_BUNDLE"
dotnet publish "$ROOT_DIR/backend/GecisNotlari.csproj" \
  -c Release \
  -r "$RID" \
  --self-contained true \
  -p:PublishSingleFile=false \
  -p:DebugType=none \
  -p:DebugSymbols=false \
  -o "$PUBLISH_DIR"

echo "==> 3/3 macOS .app paketi oluşturuluyor..."
mkdir -p "$APP_BUNDLE/Contents/MacOS" "$APP_BUNDLE/Contents/Resources"
cp -R "$PUBLISH_DIR/"* "$APP_BUNDLE/Contents/MacOS/"
cp "$ROOT_DIR/backend/Assets/AppIcon.icns" "$APP_BUNDLE/Contents/Resources/AppIcon.icns"
chmod +x "$APP_BUNDLE/Contents/MacOS/GecisNotlari"

cat > "$APP_BUNDLE/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>tr</string>
  <key>CFBundleDisplayName</key>
  <string>Geçiş Notları</string>
  <key>CFBundleExecutable</key>
  <string>GecisNotlari</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>com.kagandeniz.gecisnotlari</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>Geçiş Notları</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
</dict>
</plist>
PLIST

rm -rf "$PUBLISH_DIR"
codesign --force --deep --sign - "$APP_BUNDLE" 2>/dev/null || true
xattr -cr "$APP_BUNDLE" 2>/dev/null || true

echo ""
echo "Hazır: $APP_BUNDLE"
echo "Uygulamalar klasörüne taşımak için: cp -R \"$APP_BUNDLE\" /Applications/"
