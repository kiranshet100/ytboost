$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent $PSScriptRoot
$Manifest = Get-Content (Join-Path $Root "manifest.json") -Raw | ConvertFrom-Json
$Version = $Manifest.version
$DistDir = Join-Path $Root "dist"
$StageDir = Join-Path $DistDir "_stage"
$ZipPath = Join-Path $DistDir ("ytboost-v" + $Version + ".zip")

if (Test-Path $StageDir) { Remove-Item $StageDir -Recurse -Force }
if (Test-Path $ZipPath) { Remove-Item $ZipPath -Force }
New-Item -ItemType Directory -Path $StageDir -Force | Out-Null

Copy-Item (Join-Path $Root "manifest.json") (Join-Path $StageDir "manifest.json")
Copy-Item (Join-Path $Root "icons") (Join-Path $StageDir "icons") -Recurse
Copy-Item (Join-Path $Root "src") (Join-Path $StageDir "src") -Recurse

Compress-Archive -Path (Join-Path $StageDir "*") -DestinationPath $ZipPath -Force
Remove-Item $StageDir -Recurse -Force

Write-Host "Built release archive:" $ZipPath
