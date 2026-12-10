param(
  [string]$Rid = "win-x64"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$DistMcp = Join-Path $Root "dist\mcp-win"
$InstallDir = Join-Path $env:LOCALAPPDATA "GecisNotlari\mcp"
$McpExe = Join-Path $InstallDir "GecisNotlari.Mcp.exe"
$SkillSrc = Join-Path $Root "skills\gecis-notlari\SKILL.md"

Write-Host "==> 1/3 GecisNotlari.Mcp ($Rid) tek dosya olarak derleniyor..."
if (Test-Path $DistMcp) { Remove-Item $DistMcp -Recurse -Force }
New-Item -ItemType Directory -Path $DistMcp, $InstallDir -Force | Out-Null

dotnet publish (Join-Path $Root "mcp\GecisNotlari.Mcp.csproj") `
  -c Release `
  -r $Rid `
  --self-contained true `
  -p:PublishSingleFile=true `
  -p:IncludeNativeLibrariesForSelfExtract=true `
  -p:DebugType=none `
  -p:DebugSymbols=false `
  -o $DistMcp

Copy-Item (Join-Path $DistMcp "GecisNotlari.Mcp.exe") $McpExe -Force

Write-Host "==> 2/3 gecis-notlari Skill kuruluyor..."
$SkillTargets = @(
  (Join-Path $HOME ".gemini\config\skills\gecis-notlari"),
  (Join-Path $HOME ".agents\skills\gecis-notlari")
)
if (Test-Path (Join-Path $HOME ".claude")) {
  $SkillTargets += (Join-Path $HOME ".claude\skills\gecis-notlari")
}

foreach ($t in $SkillTargets) {
  New-Item -ItemType Directory -Path $t -Force | Out-Null
  Copy-Item $SkillSrc (Join-Path $t "SKILL.md") -Force
  Write-Host "  OK $t\SKILL.md"
}

Write-Host "==> 3/3 MCP yapılandırma örnekleri:"
Write-Host "MCP binary: $McpExe"
Write-Host ""
Write-Host "Claude Code CLI:"
Write-Host "  claude mcp add --scope user gecis-notlari -- `"$McpExe`""
Write-Host ""
Write-Host "JSON (Claude Desktop / Gemini / Antigravity):"
$Escaped = $McpExe.Replace("\", "\\")
Write-Host "{ `"mcpServers`": { `"gecis-notlari`": { `"command`": `"$Escaped`", `"args`": [] } } }"
