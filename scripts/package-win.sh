#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
RID="${1:-win-x64}"
OUT_DIR="$ROOT_DIR/dist/windows"

echo "==> 1/2 Frontend derleniyor..."
npm --prefix "$ROOT_DIR/frontend" run build

if [ ! -f "$ROOT_DIR/backend/Assets/app.ico" ]; then
  echo "==> İkonlar üretiliyor..."
  "$ROOT_DIR/scripts/generate-icons.sh"
fi

echo "==> 2/2 Windows (${RID}) tek dosya GecisNotlari.exe üretiliyor..."
rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR"

dotnet publish "$ROOT_DIR/backend/GecisNotlari.csproj" \
  -c Release \
  -r "$RID" \
  --self-contained true \
  -p:PublishSingleFile=true \
  -p:EmbedWwwroot=true \
  -p:IncludeNativeLibrariesForSelfExtract=true \
  -p:DebugType=none \
  -p:DebugSymbols=false \
  -o "$OUT_DIR"

# Remove any leftover static config files so dist/windows stays clean with executables
find "$OUT_DIR" -maxdepth 1 -type f ! -name 'GecisNotlari.exe' ! -name 'GecisNotlari.Mcp.exe' -delete
rm -rf "$OUT_DIR/wwwroot"

echo "==> 3/3 Windows (${RID}) tek dosya GecisNotlari.Mcp.exe üretiliyor..."
dotnet publish "$ROOT_DIR/mcp/GecisNotlari.Mcp.csproj" \
  -c Release \
  -r "$RID" \
  --self-contained true \
  -p:PublishSingleFile=true \
  -p:IncludeNativeLibrariesForSelfExtract=true \
  -p:DebugType=none \
  -p:DebugSymbols=false \
  -o "$OUT_DIR"

find "$OUT_DIR" -maxdepth 1 -type f ! -name 'GecisNotlari.exe' ! -name 'GecisNotlari.Mcp.exe' -delete

echo ""
echo "Hazır:"
ls -lh "$OUT_DIR/GecisNotlari.exe" "$OUT_DIR/GecisNotlari.Mcp.exe"
