$ErrorActionPreference = "Continue"

# Add tools to PATH
$env:Path = "C:\Program Files\nodejs;c:\Projects\VsCode\Fun mall\flutter_sdk\bin;$env:Path"

Write-Host "=== Step 1: npm install ==="
Push-Location "$PSScriptRoot\backend"
npm install
Pop-Location

Write-Host ""
Write-Host "=== Step 2: Flutter create ==="
$orbAppPath = "$PSScriptRoot\orb_app"
if (-not (Test-Path "$orbAppPath\pubspec.yaml")) {
    flutter create --org com.orbassistant --project-name orb_app --platforms windows $orbAppPath
} else {
    Write-Host "Flutter project already has pubspec.yaml, skipping create"
}

Write-Host ""
Write-Host "=== DONE ==="
