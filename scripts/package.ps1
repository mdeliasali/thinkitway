<#
  Builds the source archive that gets uploaded to the marketplace.

      powershell -ExecutionPolicy Bypass -File scripts/package.ps1

  Only product files are copied - local state, secrets and AI-session debris
  are left out on purpose (a .db file or a .env would fail the marketplace
  "no committed secrets" check).

  Output: dist\whatsapp-ai-support-console-v<version>.zip
#>
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$pkg = Get-Content (Join-Path $root "package.json") -Raw | ConvertFrom-Json
$name = "whatsapp-ai-support-console"
$version = $pkg.version
$stagingRoot = Join-Path $root ".package"
$staging = Join-Path $stagingRoot $name
$dist = Join-Path $root "dist"
$zip = Join-Path $dist "$name-v$version.zip"

# Files and folders that make up the product.
$include = @(
  "src",
  "prisma",
  "database",
  "public",
  "scripts",
  "docs",
  "screenshots",
  "README.md",
  "HowToSetup.md",
  "CLAUDE.md",
  "AGENTS.md",
  "CHANGELOG.md",
  "LICENSE-NOTE.md",
  "Caddyfile",
  "render.yaml",
  "Dockerfile",
  ".dockerignore",
  "docker-compose.yml",
  ".env.example",
  ".gitignore",
  "components.json",
  "eslint.config.mjs",
  "next.config.ts",
  "package.json",
  "package-lock.json",
  "postcss.config.mjs",
  "tailwind.config.ts",
  "tsconfig.json"
)

# Never ship these, even if they sit inside an included folder.
$excludeNames = @(".env", "*.db", "*.db-journal", "*.log", "*.tsbuildinfo")

if (Test-Path $stagingRoot) { Remove-Item $stagingRoot -Recurse -Force }
New-Item -ItemType Directory -Path $staging -Force | Out-Null

$copied = 0
$missing = @()
foreach ($item in $include) {
  $source = Join-Path $root $item
  if (-not (Test-Path -LiteralPath $source)) { $missing += $item; continue }
  $destination = Join-Path $staging $item
  if (Test-Path -LiteralPath $source -PathType Container) {
    New-Item -ItemType Directory -Path (Split-Path $destination) -Force | Out-Null
    Copy-Item -LiteralPath $source -Destination $destination -Recurse -Force
  } else {
    New-Item -ItemType Directory -Path (Split-Path $destination) -Force | Out-Null
    Copy-Item -LiteralPath $source -Destination $destination -Force
  }
  $copied++
}

# Strip excluded files from the staging copy.
foreach ($pattern in $excludeNames) {
  Get-ChildItem -Path $staging -Recurse -File -Filter $pattern -Force -ErrorAction SilentlyContinue |
    Remove-Item -Force
}

if ($missing.Count -gt 0) {
  Write-Warning ("Not found, skipped: " + ($missing -join ", "))
}

New-Item -ItemType Directory -Path $dist -Force | Out-Null
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path (Join-Path $stagingRoot "*") -DestinationPath $zip -CompressionLevel Optimal

$fileCount = (Get-ChildItem -Path $staging -Recurse -File -Force | Measure-Object).Count
$size = [Math]::Round((Get-Item $zip).Length / 1KB, 1)

Write-Host ""
Write-Host "Archive : $zip"
Write-Host "Files   : $fileCount"
Write-Host "Size    : $size KB"
Write-Host "Version : $version"
Write-Host ""
Write-Host "Verify before uploading:"
Write-Host "  - no .env, no *.db, no secrets inside"
Write-Host "  - node_modules and .next are not included"
