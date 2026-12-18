<#
.SYNOPSIS
  Validate, bump, publish, and push this npm package.
#>
[CmdletBinding()]
param(
  [ValidateSet("patch", "minor", "major", "prepatch", "preminor", "premajor", "prerelease")]
  [string]$Bump = "patch",
  [string]$PreId,
  [string]$Message,
  [string]$Otp,
  [string]$Tag,
  [switch]$SkipTests,
  [switch]$DryRun,
  [switch]$Yes,
  [switch]$NoPush
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Fail([string]$Text) {
  Write-Host "ERROR: $Text" -ForegroundColor Red
  exit 1
}

function Run-Checked([string]$Label, [scriptblock]$Command) {
  Write-Host "-> $Label" -ForegroundColor Cyan
  & $Command
  if ($LASTEXITCODE -ne 0) {
    Fail "$Label failed (exit $LASTEXITCODE)"
  }
}

foreach ($command in @("git", "npm")) {
  if (-not (Get-Command $command -ErrorAction SilentlyContinue)) {
    Fail "$command is not installed or is not on PATH"
  }
}

$repoRoot = git rev-parse --show-toplevel 2>$null
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($repoRoot)) {
  Fail "Current directory is not inside a git repository"
}
Set-Location $repoRoot.Trim()

$branch = git rev-parse --abbrev-ref HEAD
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($branch) -or $branch.Trim() -eq "HEAD") {
  Fail "Could not determine a release branch"
}
$branch = $branch.Trim()

git remote get-url origin *> $null
if ($LASTEXITCODE -ne 0) {
  Fail "No origin git remote is configured"
}

$porcelain = @(git status --porcelain)
if ($porcelain.Count -gt 0) {
  Fail "Working tree is not clean. Commit or stash changes first."
}

if (-not (Test-Path -LiteralPath "package.json")) {
  Fail "package.json was not found"
}

$package = Get-Content -LiteralPath "package.json" -Raw | ConvertFrom-Json
if ([string]::IsNullOrWhiteSpace([string]$package.name)) {
  Fail "package.json is missing name"
}
if ([string]::IsNullOrWhiteSpace([string]$package.version)) {
  Fail "package.json is missing version"
}
if (($package.PSObject.Properties.Name -contains "private") -and $package.private -eq $true) {
  Fail "This package is marked private"
}

$packageName = [string]$package.name
$currentVersion = [string]$package.version
$registry = "https://registry.npmjs.org/"

if ($PreId -and $Bump -notin @("prepatch", "preminor", "premajor", "prerelease")) {
  Fail "PreId requires a prerelease bump"
}

if (-not $Tag -and $Bump -in @("prepatch", "preminor", "premajor", "prerelease")) {
  $Tag = if ($PreId) { $PreId } else { "next" }
}

if (-not $DryRun) {
  $npmUser = npm whoami --registry $registry 2>$null
  if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($npmUser)) {
    Fail "Not logged in to npm. Run npm login first."
  }
  Write-Host "npm user: $($npmUser.Trim())" -ForegroundColor Green
}

if (-not $SkipTests) {
  if ($package.scripts.PSObject.Properties.Name -contains "lint") {
    Run-Checked "lint" { npm run lint }
  }
  if ($package.scripts.PSObject.Properties.Name -contains "test") {
    Run-Checked "tests" { npm test }
  }
  if ($package.scripts.PSObject.Properties.Name -contains "build") {
    Run-Checked "app build" { npm run build }
  }
  if ($package.scripts.PSObject.Properties.Name -contains "build:lib") {
    Run-Checked "library build" { npm run build:lib }
  }
}

Run-Checked "npm package dry run" { npm pack --dry-run }

$previewArgs = @("version", $Bump, "--dry-run", "--ignore-scripts", "--no-git-tag-version", "--no-commit-hooks")
if ($PreId) {
  $previewArgs += @("--preid", $PreId)
}

$previewDir = Join-Path ([System.IO.Path]::GetTempPath()) ("liquidglass-preview-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $previewDir -Force | Out-Null
try {
  Copy-Item -LiteralPath "package.json" -Destination (Join-Path $previewDir "package.json")
  Push-Location $previewDir
  try {
    $null = & npm @previewArgs 2>&1
    if ($LASTEXITCODE -ne 0) {
      Fail "Could not calculate the next version"
    }
    $previewPackage = Get-Content -LiteralPath "package.json" -Raw | ConvertFrom-Json
    $newVersion = [string]$previewPackage.version
  }
  finally {
    Pop-Location
  }
}
finally {
  Remove-Item -LiteralPath $previewDir -Recurse -Force -ErrorAction SilentlyContinue
}

Write-Host "release: v$currentVersion -> v$newVersion" -ForegroundColor Yellow

if ($DryRun) {
  Write-Host "DRY RUN complete. No files, commits, tags, or npm releases changed." -ForegroundColor Green
  exit 0
}

if ([string]::IsNullOrWhiteSpace($Message)) {
  if (-not $Yes) {
    $Message = Read-Host "Release message"
  }
  if ([string]::IsNullOrWhiteSpace($Message)) {
    $Message = "$Bump bump"
  }
}
$Message = ($Message -replace "[\r\n]+", " ").Trim()

$existingVersion = npm view "$packageName@$newVersion" version --registry $registry 2>$null
if ($LASTEXITCODE -eq 0 -and -not [string]::IsNullOrWhiteSpace($existingVersion)) {
  Fail "v$newVersion is already published"
}

$versionArgs = @("version", $Bump)
if ($PreId) {
  $versionArgs += @("--preid", $PreId)
}
$versionArgs += @("-m", "release: %s - $Message")

Run-Checked "npm version bump" { npm @versionArgs }

$publishArgs = @("publish", "--registry", $registry)
if ($Tag) {
  $publishArgs += @("--tag", $Tag)
}
if ($Otp) {
  $publishArgs += @("--otp", $Otp)
}

$published = $false
$otpPrompted = $false
while (-not $published) {
  npm @publishArgs 2>&1
  $publishExit = $LASTEXITCODE
  if ($publishExit -eq 0) {
    $published = $true
    break
  }

  if (-not $Otp -and -not $otpPrompted -and -not $Yes) {
    $otpPrompted = $true
    $Otp = Read-Host "Enter the 6-digit npm OTP"
    if ($Otp -match "^\d{6}$") {
      $publishArgs += @("--otp", $Otp)
      continue
    }
  }

  Fail "npm publish failed (exit $publishExit)"
}

if (-not $NoPush) {
  Run-Checked "git push and tags" { git push origin $branch --follow-tags }
}

Write-Host "PUBLISHED: $packageName v$newVersion" -ForegroundColor Green
