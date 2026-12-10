param(
  [string]$Rid = "win-x64"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$OutDir = Join-Path $Root "dist\windows"

Write-Host "==> 1/2 Frontend derleniyor..."
npm --prefix (Join-Path $Root "frontend") run build

Write-Host "==> 2/2 Windows ($Rid) tek dosya GecisNotlari.exe üretiliyor..."
if (Test-Path $OutDir) { Remove-Item $OutDir -Recurse -Force }
New-Item -ItemType Directory -Path $OutDir | Out-Null

dotnet publish (Join-Path $Root "backend\GecisNotlari.csproj") `
  -c Release `
  -r $Rid `
  --self-contained true `
  -p:PublishSingleFile=true `
  -p:EmbedWwwroot=true `
  -p:IncludeNativeLibrariesForSelfExtract=true `
  -p:DebugType=none `
  -p:DebugSymbols=false `
  -o $OutDir

Get-ChildItem -Path $OutDir -File | Where-Object { $_.Name -ne "GecisNotlari.exe" } | Remove-Item -Force
$Www = Join-Path $OutDir "wwwroot"
if (Test-Path $Www) { Remove-Item $Www -Recurse -Force }

Write-Host ""
Write-Host "Hazır: $(Join-Path $OutDir 'GecisNotlari.exe')"
