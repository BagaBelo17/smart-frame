#!/usr/bin/env pwsh
# ==============================================================================
# Smart Frame — Clean Build Artifacts
# Usage: .\scripts\clean.ps1 [-All]
# -All also removes node_modules (full reset)
# ==============================================================================

param(
    [switch]$All
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$Root = Split-Path $PSScriptRoot -Parent

$targets = @('dist', '.webpack', '.parcel-cache', 'out')
if ($All) { $targets += 'node_modules' }

Write-Host ""
Write-Host "=== Clean ===" -ForegroundColor Cyan

foreach ($dir in $targets) {
    $path = Join-Path $Root $dir
    if (Test-Path $path) {
        Remove-Item -Recurse -Force $path
        Write-Host "  Removed: $dir" -ForegroundColor Gray
    }
}

Write-Host "Done." -ForegroundColor Green
Write-Host ""
