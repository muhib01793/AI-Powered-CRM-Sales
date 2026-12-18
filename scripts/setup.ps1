# First-time setup for Windows (PowerShell 7 or Windows PowerShell 5.1).
# Usage (from the repository root):  powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

function Ensure-EnvFile($dir) {
  $target = Join-Path $dir '.env'
  if ($dir -like '*frontend*') { $target = Join-Path $dir '.env.local' }
  $example = Join-Path $dir '.env.example'
  if (-not (Test-Path $target)) {
    Copy-Item $example $target
    Write-Host "Created $target from .env.example. Edit it before starting the app." -ForegroundColor Yellow
  }
}

Ensure-EnvFile (Join-Path $root 'backend')
Ensure-EnvFile (Join-Path $root 'frontend')

Write-Host 'Installing backend dependencies...' -ForegroundColor Cyan
Push-Location (Join-Path $root 'backend'); npm install; Pop-Location

Write-Host 'Installing frontend dependencies...' -ForegroundColor Cyan
Push-Location (Join-Path $root 'frontend'); npm install; Pop-Location

Write-Host 'Next steps:' -ForegroundColor Green
Write-Host '  1. Set DATABASE_URL and JWT_SECRET in backend\.env'
Write-Host '  2. npm --prefix backend run prisma:deploy'
Write-Host '  3. npm --prefix backend run prisma:seed'
Write-Host '  4. npm --prefix backend run start:dev      (API on http://localhost:4000)'
Write-Host '  5. npm --prefix frontend run dev           (web app on http://localhost:3000)'
