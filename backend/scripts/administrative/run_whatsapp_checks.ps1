$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$localDeps = Join-Path $repoRoot ".codex_pydeps"

if (Test-Path $localDeps) {
    if ($env:PYTHONPATH) {
        $env:PYTHONPATH = "$localDeps;$env:PYTHONPATH"
    }
    else {
        $env:PYTHONPATH = $localDeps
    }
}

Write-Host "Running WhatsApp foundation tests..." -ForegroundColor Cyan
python (Join-Path $repoRoot "backend\tests\integration\test_whatsapp_foundation.py")

Write-Host "Running WhatsApp router tests..." -ForegroundColor Cyan
python (Join-Path $repoRoot "backend\tests\integration\test_whatsapp_router.py")

Write-Host "WhatsApp checks completed." -ForegroundColor Green
