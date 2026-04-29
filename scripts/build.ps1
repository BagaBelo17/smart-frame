#!/usr/bin/env pwsh
# ==============================================================================
# Smart Frame — Windows Build Script
# Usage: .\scripts\build.ps1 [-Target nsis|portable|both]
# Output: dist/ folder containing installer and/or portable exe
# ==============================================================================

param(
    [ValidateSet('nsis','portable','both')]
    [string]$Target = 'both'
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$Root = Split-Path $PSScriptRoot -Parent
Set-Location $Root

Write-Host ""
Write-Host "=== Smart Frame Build ===" -ForegroundColor Cyan
Write-Host "Root  : $Root"
Write-Host "Target: $Target"
Write-Host ""

# ── 1. Install / verify dependencies ─────────────────────────────────────────
Write-Host "[1/3] Installing dependencies..." -ForegroundColor Yellow
npm ci --prefer-offline
if ($LASTEXITCODE -ne 0) {
    npm install
    if ($LASTEXITCODE -ne 0) { throw "npm install failed" }
}

# ── 2. Clean previous build output ───────────────────────────────────────────
Write-Host "[2/3] Cleaning previous dist/..." -ForegroundColor Yellow
if (Test-Path "$Root\dist") {
    Remove-Item -Recurse -Force "$Root\dist"
}

# ── 3. Build ──────────────────────────────────────────────────────────────────
Write-Host "[3/3] Building distribution..." -ForegroundColor Yellow

switch ($Target) {
    'nsis'     { npx electron-builder --win nsis     }
    'portable' { npx electron-builder --win portable }
    'both'     { npx electron-builder --win          }
}

if ($LASTEXITCODE -ne 0) { throw "electron-builder failed (exit $LASTEXITCODE)" }

# ── Done ──────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "=== Build complete ===" -ForegroundColor Green
Write-Host "Output files:"
Get-ChildItem "$Root\dist" -Filter "*.exe" | ForEach-Object {
    $size = [math]::Round($_.Length / 1MB, 1)
    Write-Host "  $($_.Name)  ($size MB)"
}
Write-Host ""
