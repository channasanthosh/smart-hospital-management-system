Write-Host "Building React production bundle..."
Set-Location "$PSScriptRoot\frontend"
npm.cmd run build
Write-Host "Starting SmartCare AI server on http://127.0.0.1:8000 ..."
Set-Location "$PSScriptRoot\backend"
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
