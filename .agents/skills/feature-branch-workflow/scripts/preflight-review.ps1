$ErrorActionPreference = "Stop"

$RepoRoot = (git rev-parse --show-toplevel).Trim()
if (-not $RepoRoot) {
  throw "Not inside a git repository."
}

Set-Location $RepoRoot

$Branch = (git rev-parse --abbrev-ref HEAD).Trim()
if ($Branch -eq "main" -or $Branch -eq "master") {
  throw "Refusing to proceed on '$Branch'. Create a feature branch first (e.g. git checkout -b feat/my-change)."
}
Write-Host "Current branch:" $Branch

$Email = (git config user.email).Trim()
if (-not $Email -or ($Email -notmatch "@users\.noreply\.github\.com$")) {
  throw "Git user.email '$Email' is not a GitHub noreply email. Set a local noreply email before committing."
}
Write-Host "Git author email OK:" $Email

$Candidates = @()
$Candidates += git diff --name-only --cached
$Candidates += git diff --name-only
$Candidates += git ls-files --others --exclude-standard
$Files = $Candidates | Where-Object { $_ } | Sort-Object -Unique

if ($Files.Count -eq 0) {
  Write-Host "No changed or untracked files found."
  exit 0
}

$SecretPattern = '(?i)(C:\\Users\\|C:/Users/|/Users/|@gmail\.com|@yahoo\.com|@outlook\.com|@hotmail\.com|ghp_[A-Za-z0-9]+|gho_[A-Za-z0-9]+|AKIA[0-9A-Z]{16}|BEGIN [A-Z ]*PRIVATE KEY)'

foreach ($Rel in $Files) {
  $FullPath = Join-Path $RepoRoot $Rel
  if (-not (Test-Path $FullPath -PathType Leaf)) { continue }
  if ($Rel -match '\.(png|jpg|jpeg|gif|ico|zip|woff2?)$') { continue }

  # Avoid flagging this script's own pattern definition line
  $Lines = @(Get-Content $FullPath)
  for ($i = 0; $i -lt $Lines.Count; $i++) {
    $Line = $Lines[$i]
    if ($Rel -like '*preflight-review.ps1' -and $Line -match '^\$SecretPattern') { continue }
    if ($Line -match $SecretPattern) {
      throw "Potential private or sensitive info detected in $Rel line $($i + 1): $Line"
    }
  }
}

Write-Host "Privacy scan passed across $($Files.Count) file(s)."
git status --short
