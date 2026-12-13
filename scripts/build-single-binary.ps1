$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot

Write-Host "==> 1/2 Building React frontend bundle..." -ForegroundColor Cyan
npm run build --prefix (Join-Path $RootDir "frontend")

Write-Host "==> 2/2 Building single standalone Rust binary (with embedded frontend)..." -ForegroundColor Cyan
cargo build --release --manifest-path (Join-Path $RootDir "backend\Cargo.toml")

$DistDir = Join-Path $RootDir "dist"
if (!(Test-Path $DistDir)) {
    New-Item -ItemType Directory -Path $DistDir | Out-Null
}

$SourceBin = Join-Path $RootDir "backend\target\release\king-fisher.exe"
$TargetBin = Join-Path $DistDir "king-fisher.exe"
Copy-Item -Path $SourceBin -Destination $TargetBin -Force

Write-Host ""
Write-Host "Done! Single binary ready at:" -ForegroundColor Green
Write-Host "  $TargetBin"
Get-Item $TargetBin | Select-Object Name, Length, LastWriteTime
