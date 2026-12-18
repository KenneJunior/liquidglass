<#
.SYNOPSIS
    Defensive, zero-drama npm release & publish pipeline.

.DESCRIPTION
    Runs pre-flight checks (git, package metadata, auth, remote sync),
    lint/test/build, bumps the package version, publishes to npm, and
    optionally pushes the release back to git.

    -DryRun performs validation and uses npm's own --dry-run for publishing.
    It does not change package files, create commits/tags, publish, or push.

.PARAMETER Bump
    Version bump type passed to npm version. Default: patch.

.PARAMETER PreId
    Prerelease identifier (for example: beta or rc).

.PARAMETER Message
    Release message. Supplying this skips the interactive prompt.

.PARAMETER Otp
    One-time password forwarded to npm publish when required. If omitted and npm returns an OTP challenge, the script prompts interactively and retries once.

.PARAMETER Tag
    npm dist-tag used for publishing. For prereleases, defaults to PreId
    when supplied, otherwise 'next'.

.PARAMETER SkipTests
    Skip lint, test, and build entirely.

.PARAMETER DryRun
    Validate the release and preview the npm publish payload without
    changing package files, committing, tagging, publishing, or pushing.

.PARAMETER Yes
    Non-interactive mode. Auto-confirms prompts.

.PARAMETER NoPush
    Publish to npm but skip the final git push.

.EXAMPLE
    ./release.ps1
.EXAMPLE
    ./release.ps1 -Bump minor -Message "add dark mode"
.EXAMPLE
    ./release.ps1 -Bump prerelease -PreId beta -Tag beta -Yes
.EXAMPLE
    ./release.ps1 -DryRun
#>
[CmdletBinding()]
param(
  [ValidateSet('patch', 'minor', 'major', 'prepatch', 'preminor', 'premajor', 'prerelease')]
  [string]$Bump = 'patch',

  [string]$PreId,
  [string]$Message,
  [string]$Otp,
  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._-]*$')]
  [string]$Tag,

  [switch]$SkipTests,
  [switch]$DryRun,
  [switch]$Yes,
  [switch]$NoPush
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$script:Stopwatch = [System.Diagnostics.Stopwatch]::StartNew()

# ── UI helpers ──────────────────────────────────────────────────────
function Write-Banner {
  $pkgName = 'Local Package'
  $pkgVersion = 'v0.0.0'
  $gitName = 'No remote'

  # Never let banner rendering hide the real pre-flight error.
  if (Test-CommandExists 'git') {
    try {
      $remoteLines = @(git remote -v 2>$null)
      if ($remoteLines.Count -gt 0) {
        $gitName = [string]$remoteLines[0]
        $gitName = $gitName -replace '\s+\(fetch\)$', '' -replace '\s+\(push\)$', ''
      }
    }
    catch {
      $gitName = 'Remote unavailable'
    }
  }

  if (Test-Path -LiteralPath 'package.json') {
    try {
      $pkg = Get-Content -LiteralPath 'package.json' -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
      if ($pkg.name) { $pkgName = [string]$pkg.name }
      if ($pkg.version) { $pkgVersion = 'v' + [string]$pkg.version }
    }
    catch {
      # Detailed package validation happens later.
    }
  }

  Clear-Host
  Write-Host "`n"

  Write-Host '    _   ______  __  ___ ' -ForegroundColor Cyan -NoNewline
  Write-Host '   NPM RELEASE PIPELINE' -ForegroundColor White

  Write-Host '   / | / / __ \/  |/  / ' -ForegroundColor Cyan -NoNewline
  Write-Host '   ───────────────────────────────' -ForegroundColor DarkGray

  Write-Host '  /  |/ / /_/ / /|_/ /  ' -ForegroundColor Cyan -NoNewline
  Write-Host "   📦 $pkgName " -ForegroundColor Yellow -NoNewline
  Write-Host "[$pkgVersion]" -ForegroundColor Green

  Write-Host ' / /|  / ____/ /  / /   ' -ForegroundColor Cyan -NoNewline
  Write-Host "   🚀 $gitName" -ForegroundColor Gray

  Write-Host '/_/ |_/_/   /_/  /_/    ' -ForegroundColor Cyan -NoNewline
  Write-Host '   ⚡ Automated & Secure' -ForegroundColor DarkGray

  Write-Host "`n"
}

function Write-Header ([string]$Text) {
  $pad = [Math]::Max(0, 46 - $Text.Length)
  Write-Host "`n🚀 $Text " -ForegroundColor Cyan -NoNewline
  Write-Host ('─' * $pad) -ForegroundColor DarkGray
}
function Write-Step    ([string]$Text) { Write-Host "➡️  $Text" -ForegroundColor Blue }
function Write-Success ([string]$Text) { Write-Host "✅  $Text" -ForegroundColor Green }
function Write-Warn    ([string]$Text) { Write-Host "⚠️  $Text" -ForegroundColor Yellow }
function Write-Fail    ([string]$Text) { Write-Host "❌  $Text" -ForegroundColor Red }
function Write-Info    ([string]$Text) { Write-Host "   $Text" -ForegroundColor DarkGray }

function Format-Duration ([TimeSpan]$Span) {
  if ($Span.TotalMinutes -ge 1) {
    return '{0}m {1}s' -f [int]$Span.TotalMinutes, $Span.Seconds
  }
  return '{0:N1}s' -f $Span.TotalSeconds
}

function Test-CommandExists ([string]$Name) {
  return [bool](Get-Command $Name -ErrorAction SilentlyContinue)
}

function Get-OptionalProperty {
  param(
    [AllowNull()][object]$Object,
    [Parameter(Mandatory)][string]$Name
  )

  if ($null -eq $Object) { return $null }

  $property = $Object.PSObject.Properties[$Name]
  if ($null -eq $property) { return $null }

  return $property.Value
}

function Confirm-Action {
  param([Parameter(Mandatory)][string]$Prompt, [switch]$DefaultYes)

  if ($Yes) { return $true }

  $suffix = if ($DefaultYes) { '(Y/n)' } else { '(y/N)' }
  $resp = Read-Host "   $Prompt $suffix"
  if ([string]::IsNullOrWhiteSpace($resp)) { return $DefaultYes.IsPresent }
  return $resp.Trim().ToLowerInvariant() -eq 'y'
}

function Get-SafeMessage ([string]$Text) {
  # Arguments are passed as an array, so shell quoting is not needed here.
  # Only collapse line breaks so the generated Git commit stays one line.
  return ($Text -replace '[\r\n]+', ' ').Trim()
}

function Read-Otp {
  while ($true) {
    $value = Read-Host '   Enter the 6-digit npm OTP from your authenticator'
    if ($value -match '^\d{6}$') {
      return $value
    }
    Write-Warn 'OTP must be exactly 6 digits. Try again.'
  }
}

function Invoke-NpmPackCheck {
  param([string]$Registry)

  $packArgs = @('pack', '--dry-run', '--json')
  if ($Registry -and $Registry -ne '(unknown)') {
    $packArgs += @('--registry', $Registry)
  }

  $packOutputFile = Join-Path ([System.IO.Path]::GetTempPath()) ('npm-pack-' + [guid]::NewGuid().ToString('N') + '.json')
  try {
    & npm @packArgs *> $packOutputFile
    if ($LASTEXITCODE -ne 0) {
      return [pscustomobject]@{ Success = $false; Message = 'npm pack --dry-run failed.' }
    }

    $packJson = Get-Content -LiteralPath $packOutputFile -Raw -ErrorAction Stop
    $pack = $packJson | ConvertFrom-Json -ErrorAction Stop
    $entry = if ($pack -is [array]) { $pack[0] } else { $pack }
    $fileCount = @(Get-OptionalProperty -Object $entry -Name 'files').Count

    return [pscustomobject]@{
      Success = ($fileCount -gt 0)
      FileCount = $fileCount
      Size = [int64](Get-OptionalProperty -Object $entry -Name 'size')
      Message = if ($fileCount -gt 0) { "npm pack preview contains $fileCount file(s)." } else { 'npm pack preview returned no package files.' }
    }
  }
  catch {
    return [pscustomobject]@{ Success = $false; Message = $_.Exception.Message }
  }
  finally {
    Remove-Item -LiteralPath $packOutputFile -Force -ErrorAction SilentlyContinue
  }
}

function Invoke-NpmPublish {
  param([Parameter(Mandatory)][string[]]$Arguments)

  # Capture npm output so we can detect an OTP challenge while still
  # echoing every line to the console exactly once.
  $outputFile = Join-Path ([System.IO.Path]::GetTempPath()) ('npm-publish-' + [guid]::NewGuid().ToString('N') + '.log')

  try {
    & npm @Arguments 2>&1 | Tee-Object -FilePath $outputFile
    $exitCode = $LASTEXITCODE
    $output = if (Test-Path -LiteralPath $outputFile) {
      @(Get-Content -LiteralPath $outputFile -ErrorAction SilentlyContinue)
    }
    else {
      @()
    }

    return [pscustomobject]@{
      Success   = ($exitCode -eq 0)
      ExitCode  = $exitCode
      Output    = $output
      OtpNeeded = (($output -join [Environment]::NewLine) -match '(?i)EOTP|one-time password|two-factor|2FA')
    }
  }
  finally {
    Remove-Item -LiteralPath $outputFile -Force -ErrorAction SilentlyContinue
  }
}

function Invoke-Timed {
  param(
    [Parameter(Mandatory)][scriptblock]$Command,
    [Parameter(Mandatory)][string]$FailMessage,
    [string]$SuccessMessage,
    [switch]$FailIsFatal = $true
  )

  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  & $Command
  $code = $LASTEXITCODE
  $sw.Stop()

  if ($code -ne 0) {
    Write-Fail "$FailMessage (exit $code)"
    if ($FailIsFatal) { exit $code }
    return $false
  }

  if ($SuccessMessage) {
    Write-Success "$SuccessMessage ($(Format-Duration $sw.Elapsed))"
  }

  return $true
}

function Get-PreviewVersion {
  param(
    [Parameter(Mandatory)][string]$BumpType,
    [string]$PrereleaseId
  )

  $previewDir = Join-Path ([System.IO.Path]::GetTempPath()) ('npm-release-preview-' + [guid]::NewGuid().ToString('N'))

  try {
    New-Item -ItemType Directory -Path $previewDir -Force | Out-Null

    Copy-Item -LiteralPath 'package.json' -Destination (Join-Path $previewDir 'package.json') -Force

    foreach ($lockFile in @('package-lock.json', 'npm-shrinkwrap.json')) {
      if (Test-Path -LiteralPath $lockFile) {
        Copy-Item -LiteralPath $lockFile -Destination (Join-Path $previewDir $lockFile) -Force
      }
    }

    Push-Location $previewDir
    try {
      $previewArgs = @(
        'version',
        $BumpType,
        '--dry-run',
        '--ignore-scripts',
        '--no-git-tag-version',
        '--no-commit-hooks'
      )

      if ($PrereleaseId) {
        $previewArgs += @('--preid', $PrereleaseId)
      }

      $null = & npm @previewArgs 2>&1
      $code = $LASTEXITCODE
      if ($code -ne 0) {
        throw "Could not calculate the preview version (npm exit $code)."
      }

      $previewPkg = Get-Content -LiteralPath 'package.json' -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
      return [string]$previewPkg.version
    }
    finally {
      Pop-Location
    }
  }
  finally {
    if (Test-Path -LiteralPath $previewDir) {
      Remove-Item -LiteralPath $previewDir -Recurse -Force -ErrorAction SilentlyContinue
    }
  }
}

# ── Main ─────────────────────────────────────────────────────────────
try {
  Clear-Host
  Write-Banner

  # 1. Environment & pre-flight -----------------------------------------------
  Write-Header 'Pre-flight Checks'

  foreach ($cmd in @('git', 'npm')) {
    if (-not (Test-CommandExists $cmd)) {
      Write-Fail "'$cmd' is not installed or not on PATH."
      exit 1
    }
  }

  Write-Step 'Verifying Git repository...'
  $null = git rev-parse --is-inside-work-tree 2>&1
  if ($LASTEXITCODE -ne 0) {
    Write-Fail 'Current directory is not a Git repository.'
    exit 1
  }

  $repoRoot = (git rev-parse --show-toplevel 2>$null)
  if ($LASTEXITCODE -eq 0 -and $repoRoot) {
    Set-Location $repoRoot.Trim()
  }

  $branch = (git rev-parse --abbrev-ref HEAD 2>$null)
  if ($LASTEXITCODE -ne 0 -or -not $branch) {
    Write-Fail 'Could not determine current branch — does this repo have any commits yet?'
    exit 1
  }
  $branch = $branch.Trim()

  if ($branch -eq 'HEAD') {
    Write-Fail 'Detached HEAD state — checkout a branch before releasing.'
    exit 1
  }

  $null = git remote get-url origin 2>$null
  if ($LASTEXITCODE -ne 0) {
    Write-Fail "No 'origin' remote configured. Add one with: git remote add origin <url>"
    exit 1
  }

  Write-Step "Checking sync with origin/$branch..."
  if ($DryRun) {
    Write-Info '[DryRun] Skipping fetch so the local Git repository is not modified.'
  }
  else {
    git fetch origin $branch --quiet *> $null
    if ($LASTEXITCODE -eq 0) {
      $behind = (git rev-list --count "HEAD..origin/$branch" 2>$null)
      if ($LASTEXITCODE -eq 0 -and $behind -match '^\d+$' -and [int]$behind -gt 0) {
        Write-Warn "Local branch is $behind commit(s) behind origin/$branch."
        if (-not (Confirm-Action 'Continue anyway?')) {
          Write-Fail 'Aborted by user.'
          exit 1
        }
      }
    }
    else {
      Write-Info "origin/$branch not found upstream yet — skipping sync check."
    }
  }

  Write-Step 'Checking working tree...'
  $porcelain = @(git status --porcelain)
  if ($porcelain.Count -gt 0) {
    Write-Fail 'Working tree is not clean. Commit or stash all changes before releasing.'
    Write-Host ($porcelain -join [Environment]::NewLine) -ForegroundColor DarkGray
    exit 1
  }

  # 2. Package inspection -------------------------------------------------------
  Write-Header 'Package Inspection'
  if (-not (Test-Path -LiteralPath 'package.json')) {
    Write-Fail 'package.json not found in the current directory.'
    exit 1
  }

  try {
    $rawPkg = Get-Content -LiteralPath 'package.json' -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
  }
  catch {
    Write-Fail "package.json is not valid JSON: $($_.Exception.Message)"
    exit 1
  }

  $pkg = $rawPkg | Select-Object name, version, private, files, scripts

  if ([string]::IsNullOrWhiteSpace([string]$pkg.name)) {
    Write-Fail "package.json is missing a 'name' field."
    exit 1
  }
  if ([string]::IsNullOrWhiteSpace([string]$pkg.version)) {
    Write-Fail "package.json is missing a 'version' field."
    exit 1
  }

  $pkgName = [string]$pkg.name
  $pkgVersion = [string]$pkg.version
  $isScoped = $pkgName.StartsWith('@', [System.StringComparison]::Ordinal)
  $isPrivate = $pkg.private -eq $true

  Write-Success "Found package: $pkgName (v$pkgVersion)"

  if ($pkgVersion -notmatch '^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$') {
    Write-Warn "Version '$pkgVersion' doesn't look like a valid semver version. npm version may reject it."
  }

  if ($isPrivate) {
    Write-Fail "Package '$pkgName' is marked 'private' and cannot be published to npm."
    exit 1
  }

  if (-not $isPrivate -and -not $pkg.files -and -not (Test-Path -LiteralPath '.npmignore')) {
    Write-Warn 'No files field and no .npmignore — npm may include more files than intended.'
  }

  $prereleaseBumps = @('prepatch', 'preminor', 'premajor', 'prerelease')
  if ($PreId -and $Bump -notin $prereleaseBumps) {
    Write-Fail "-PreId can only be used with a prerelease bump type: $($prereleaseBumps -join ', ')."
    exit 1
  }

  $publishConfig = Get-OptionalProperty -Object $rawPkg -Name 'publishConfig'
  $configuredAccess = Get-OptionalProperty -Object $publishConfig -Name 'access'
  $configuredTag = Get-OptionalProperty -Object $publishConfig -Name 'tag'
  $configuredRegistry = Get-OptionalProperty -Object $publishConfig -Name 'registry'

  if (-not $Tag -and $configuredTag) {
    $Tag = [string]$configuredTag
    Write-Info "Using package publishConfig.tag='$Tag'."
  }
  elseif ($Bump -in $prereleaseBumps -and -not $Tag) {
    $Tag = if ($PreId) { $PreId } else { 'next' }
    Write-Info "Prerelease detected; using npm dist-tag '$Tag'."
  }

  # 3. npm authentication ------------------------------------------------------
  $registry = if ($configuredRegistry) {
    [string]$configuredRegistry
  }
  else {
    $configuredNpmRegistry = (npm config get registry 2>$null)
    if ($configuredNpmRegistry) { $configuredNpmRegistry.Trim() } else { '(unknown)' }
  }

  if ($registry -eq '(unknown)') {
    Write-Fail 'Could not determine the npm registry.'
    exit 1
  }

  Write-Step 'Checking npm authentication...'
  if ($DryRun) {
    Write-Info '[DryRun] Skipping npm whoami; authentication is not required for a local publish preview.'
    $npmUser = '(dry-run)'
  }
  else {
    $npmUser = (npm whoami --registry $registry 2>$null)
    if ($LASTEXITCODE -ne 0 -or -not $npmUser) {
      Write-Fail "Not logged into npm at $registry. Run 'npm login --registry $registry' and try again."
      exit 1
    }
    $npmUser = $npmUser.Trim()
  }

  if (-not $DryRun) {
    Write-Success "Authenticated to npm as '$npmUser'."
  }
  Write-Info "Registry: $registry"

  # 4. Lint, test & build -------------------------------------------------------
  Write-Header 'Build & Validation'
  if ($SkipTests) {
    Write-Warn 'Skipping lint, tests, and build (-SkipTests).'
  }
  else {
    $scripts = if ($null -ne $pkg.scripts) {
      $pkg.scripts | Select-Object lint, test, build, 'build:lib'
    }
    else {
      $null
    }

    if ($scripts -and $scripts.lint) {
      Write-Step 'Running linter...'
      Invoke-Timed -Command { npm run lint } -FailMessage 'Lint failed. Aborting release.' -SuccessMessage 'Lint passed' | Out-Null
    }
    else {
      Write-Info "No 'lint' script found. Skipping."
    }

    if ($scripts -and $scripts.test) {
      Write-Step 'Running test suite...'
      Invoke-Timed -Command { npm test } -FailMessage 'Tests failed. Aborting release.' -SuccessMessage 'Tests passed' | Out-Null
    }
    else {
      Write-Info "No 'test' script found. Skipping."
    }

    if ($scripts -and $scripts.build) {
      Write-Step 'Building package...'
      Invoke-Timed -Command { npm run build } -FailMessage 'Build failed. Aborting release.' -SuccessMessage 'Build successful' | Out-Null
    }
    else {
      Write-Info "No 'build' script found. Skipping."
    }

    if ($scripts -and $scripts.'build:lib') {
      Write-Step 'Building publishable library bundle...'
      Invoke-Timed -Command { npm run build:lib } -FailMessage 'Library bundle failed. Aborting release.' -SuccessMessage 'Library bundle built' | Out-Null
    }

    Write-Step 'Checking npm package contents...'
    $packCheck = Invoke-NpmPackCheck -Registry $registry
    if (-not $packCheck.Success) {
      Write-Fail $packCheck.Message
      exit 1
    }
    Write-Success "$($packCheck.Message) ($([Math]::Max(1, [Math]::Ceiling($packCheck.Size / 1024))) KB)"
  }

  # 5. Version bump -------------------------------------------------------------
  Write-Header 'Version Release'

  if ($Bump -in @('major', 'premajor') -and -not (Confirm-Action "Bump type is '$Bump' — a breaking-change release. Continue?")) {
    Write-Fail 'Aborted by user.'
    exit 1
  }

  if (-not $Message -and -not $Yes) {
    $Message = Read-Host "💬 Enter release message (short) [default: $Bump bump]"
  }
  if ([string]::IsNullOrWhiteSpace($Message)) {
    $Message = "$Bump bump"
  }
  $safeMessage = Get-SafeMessage $Message

  $versionArgs = @('version', $Bump)
  if ($PreId) { $versionArgs += @('--preid', $PreId) }
  $versionArgs += @('-m', "release: %s - $safeMessage")

  Write-Step "Preparing $Bump version..."
  if ($DryRun) {
    $newVersion = Get-PreviewVersion -BumpType $Bump -PrereleaseId $PreId
    Write-Info "[DryRun] npm $($versionArgs -join ' ')"
    Write-Success "Would bump v$pkgVersion → v$newVersion"
  }
  else {
    $ok = Invoke-Timed -Command { npm @versionArgs } -FailMessage 'Failed to bump version.' -SuccessMessage 'Version bumped'
    if (-not $ok) { exit 1 }

    $newPkg = Get-Content -LiteralPath 'package.json' -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
    $newVersion = [string]$newPkg.version
    Write-Success "v$pkgVersion → v$newVersion"
  }

  # 6. Publish ------------------------------------------------------------------
  Write-Header 'Publishing'
  $publishArgs = @('publish')
  $publishArgs += @('--registry', $registry)

  if (-not $DryRun) {
    Write-Step "Checking whether v$newVersion is already published..."
    $existingVersion = (npm view "$pkgName@$newVersion" version --registry $registry 2>$null)
    if ($LASTEXITCODE -eq 0 -and $existingVersion.Trim()) {
      Write-Fail "v$newVersion is already published to $registry."
      Write-Info 'Choose a different bump or abort to avoid a duplicate release.'
      exit 1
    }
  }

  # Respect package-level publishConfig. No --access flag is forced here,
  # so an existing scoped package cannot have its access level changed silently.
  if ($configuredAccess) {
    Write-Info "Using package publishConfig.access='$configuredAccess'."
  }
  elseif ($isScoped -and $DryRun) {
    Write-Info '[DryRun] No --access flag added; npm will show the effective access.'
  }

  if ($Tag) { $publishArgs += @('--tag', $Tag) }
  if ($Otp) { $publishArgs += @('--otp', $Otp) }
  if ($DryRun) { $publishArgs += '--dry-run' }

  Write-Step "Publishing to $registry ..."

  $published = $false
  $otpPrompted = $false

  while (-not $published) {
    $publishResult = Invoke-NpmPublish -Arguments $publishArgs
    $published = $publishResult.Success

    if ($published) {
      if ($DryRun) {
        Write-Success 'Publish preview completed.'
      }
      else {
        Write-Success 'Published successfully.'
      }
      break
    }

    if (-not $DryRun -and -not $Otp -and -not $otpPrompted -and $publishResult.OtpNeeded) {
      $otpPrompted = $true
      Write-Warn 'npm requires a one-time password (2FA) for this publish.'
      if ($Yes) {
        Write-Fail 'Non-interactive mode cannot enter an OTP.'
        Write-Info "Retry this existing release with: npm publish --otp=<6-digit-code>"
        exit 1
      }

      $Otp = Read-Otp
      $publishArgs += @('--otp', $Otp)
      Write-Step 'Retrying npm publish with the supplied OTP...'
      continue
    }

    Write-Fail "Failed to publish to npm. (exit $($publishResult.ExitCode))"
    if (-not $DryRun) {
      Write-Warn "Local commit & tag for v$newVersion were created, but npm did NOT publish the package."
      Write-Info "Retry this exact version: npm publish --otp=<6-digit-code>"
      Write-Info "After publish succeeds: git push origin $branch --follow-tags"
      Write-Info "Rollback only if you intentionally want to discard the local release: git reset --hard HEAD~1; git tag -d v$newVersion"
    }
    exit 1
  }

  # 7. Push to git --------------------------------------------------------------
  Write-Header 'Git Sync'
  if ($NoPush) {
    Write-Warn 'Skipping git push (-NoPush). Push manually when ready:'
    Write-Info "git push origin $branch --follow-tags"
  }
  elseif ($DryRun) {
    Write-Info "[DryRun] git push origin $branch --follow-tags"
  }
  else {
    Write-Step "Pushing commits and tags to origin/$branch..."
    $pushed = Invoke-Timed -Command { git push origin $branch --follow-tags } `
      -FailMessage 'Failed to push to remote.' -SuccessMessage 'Pushed' -FailIsFatal:$false

    if (-not $pushed) {
      Write-Warn "Package v$newVersion is published, but the Git push failed."
      Write-Info 'Push manually: git push origin <branch> --follow-tags'
      exit 1
    }
  }

  # 8. Summary ------------------------------------------------------------------
  Write-Header 'Done'
  $elapsed = Format-Duration $script:Stopwatch.Elapsed
  if ($DryRun) {
    Write-Success 'Dry-run completed successfully. No release side effects were made. 🔎'
  }
  else {
    Write-Success 'Release completed successfully! 🎉'
  }

  Write-Host ''
  Write-Host '   package    ' -NoNewline -ForegroundColor DarkGray; Write-Host $pkgName -ForegroundColor White
  Write-Host '   version    ' -NoNewline -ForegroundColor DarkGray; Write-Host "v$pkgVersion → v$newVersion" -ForegroundColor White
  Write-Host '   branch     ' -NoNewline -ForegroundColor DarkGray; Write-Host $branch -ForegroundColor White
  Write-Host '   registry   ' -NoNewline -ForegroundColor DarkGray; Write-Host $registry -ForegroundColor White
  Write-Host '   time       ' -NoNewline -ForegroundColor DarkGray; Write-Host $elapsed -ForegroundColor White
  Write-Host ''
  exit 0

}
catch {
  Write-Fail "Unexpected error: $($_.Exception.Message)"
  exit 1
}
finally {
  [Console]::ResetColor()
}
