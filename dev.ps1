# Build frontend then start the FastAPI server.
# Use this instead of `uvicorn` directly so the SPA bundle never goes stale.

$ErrorActionPreference = "Stop"

Write-Host "Building frontend..." -ForegroundColor Cyan
Push-Location (Join-Path $PSScriptRoot "frontend")
try {
    npm run build
} finally {
    Pop-Location
}

Write-Host "`nStarting backend on http://localhost:8000" -ForegroundColor Cyan
$uvicorn = Join-Path $PSScriptRoot ".venv\Scripts\uvicorn.exe"
& $uvicorn app.main:app --reload
