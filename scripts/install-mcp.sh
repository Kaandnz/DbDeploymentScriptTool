#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SKIP_BUILD="0"
RID=""
for arg in "$@"; do
  if [ "$arg" = "--skip-build" ]; then
    SKIP_BUILD="1"
  elif [ -z "$RID" ]; then
    RID="$arg"
  fi
done
ARCH="$(uname -m)"
if [ -z "$RID" ]; then
  RID="$( [ "$ARCH" = "arm64" ] && echo "osx-arm64" || echo "osx-x64" )"
fi

MCP_BIN_DIR="$HOME/.local/bin"
MCP_BIN="$MCP_BIN_DIR/gecis-notlari-mcp"
SKILL_SRC="$ROOT_DIR/skills/gecis-notlari/SKILL.md"

mkdir -p "$MCP_BIN_DIR" "$ROOT_DIR/dist/mcp"

if [ "$SKIP_BUILD" != "1" ] || [ ! -f "$ROOT_DIR/dist/mcp/GecisNotlari.Mcp" ]; then
  echo "==> 1/3 GecisNotlari.Mcp (${RID}) tek dosya olarak derleniyor..."
  dotnet publish "$ROOT_DIR/mcp/GecisNotlari.Mcp.csproj" \
    -c Release \
    -r "$RID" \
    --self-contained true \
    -p:PublishSingleFile=true \
    -p:IncludeNativeLibrariesForSelfExtract=true \
    -p:DebugType=none \
    -p:DebugSymbols=false \
    -o "$ROOT_DIR/dist/mcp"
else
  echo "==> 1/3 Hazır GecisNotlari.Mcp binary'si kuruluyor..."
fi

cp "$ROOT_DIR/dist/mcp/GecisNotlari.Mcp" "$MCP_BIN"
chmod +x "$MCP_BIN"
codesign --force --sign - "$MCP_BIN" 2>/dev/null || true
xattr -cr "$MCP_BIN" 2>/dev/null || true

echo "==> 2/3 gecis-notlari Skill kuruluyor (Antigravity / Gemini & Claude)..."
SKILL_TARGETS=(
  "$HOME/.gemini/config/skills/gecis-notlari"
  "$HOME/.agents/skills/gecis-notlari"
)
if [ -d "$HOME/.claude" ]; then
  SKILL_TARGETS+=("$HOME/.claude/skills/gecis-notlari")
fi

for target in "${SKILL_TARGETS[@]}"; do
  mkdir -p "$target"
  cp "$SKILL_SRC" "$target/SKILL.md"
  echo "  ✓ $target/SKILL.md"
done

echo "==> 3/3 MCP yapılandırmaları güncelleniyor..."
python3 - "$MCP_BIN" <<'PY'
import json, os, sys

mcp_bin = sys.argv[1]
home = os.path.expanduser("~")

def upsert_mcp_json(path, root_key="mcpServers", create_if_dir_exists=False):
    parent = os.path.dirname(path)
    if not os.path.exists(path):
        if not (create_if_dir_exists and os.path.isdir(parent)):
            return False
        data = {}
    else:
        with open(path, "r", encoding="utf-8") as f:
            raw = f.read().strip()
            data = json.loads(raw) if raw else {}

    servers = data.setdefault(root_key, {})
    servers["gecis-notlari"] = {
        "command": mcp_bin,
        "args": []
    }

    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")
    return True

targets = [
    (os.path.join(home, ".gemini", "antigravity", "mcp_config.json"), "mcpServers", True),
    (os.path.join(home, ".gemini", "settings.json"), "mcpServers", False),
    (os.path.join(home, ".claude.json"), "mcpServers", False),
    (os.path.join(home, "Library", "Application Support", "Claude", "claude_desktop_config.json"), "mcpServers", False),
]

updated = []
for path, key, create_flag in targets:
    try:
        if upsert_mcp_json(path, key, create_flag):
            updated.append(path)
    except Exception as e:
        print(f"  ! {path} güncellenemedi: {e}")

for p in updated:
    print(f"  ✓ MCP eklendi: {p}")

if not updated:
    print("  (Otomatik güncellenecek config bulunamadı; aşağıdakini elle ekleyebilirsin)")
PY

echo ""
echo "Kurulum tamamlandı!"
echo "MCP binary : $MCP_BIN"
echo ""
echo "Manuel eklemek istersen (Claude Code CLI):"
echo "  claude mcp add --scope user gecis-notlari -- $MCP_BIN"
echo ""
echo "JSON örneği (Claude Desktop / Gemini / Antigravity):"
cat <<JSON
{
  "mcpServers": {
    "gecis-notlari": {
      "command": "$MCP_BIN",
      "args": []
    }
  }
}
JSON
