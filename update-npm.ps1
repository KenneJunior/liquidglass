#requires -Version 5.1
<#
.SYNOPSIS
    Defensive, zero-drama npm release & publish pipeline.

.DESCRIPTION
    Runs pre-flight checks (git, package metadata, auth, remote sync, version and
    tag collisions, tarball contents), lint/test/build, bumps the package version,
    publishes to npm, and optionally pushes the release back to git.

    If anything fails after the version bump, the script prints the exact commands
    to retry, finish, or roll back that release.

    -DryRun performs validation and uses npm's own --dry-run for publishing.
    It does not change package files, create commits/tags, publish, or push.

.PARAMETER Bump
    Version bump type passed to npm version. Default: patch.

.PARAMETER PreId
    Prerelease identifier (for example: beta or rc). Letters, digits and hyphens only.

.PARAMETER Message
    Release message. Supplying this skips the interactive prompt. It is sanitised
    (single line, no control characters, max 200 chars) and handed to npm through
    the environment, never on the command line.

.PARAMETER Otp
    One-time password (6 digits) for npm publish. It is handed to npm through the
    environment, not the command line. If omitted and npm returns an OTP challenge,
    the script prompts interactively (input is hidden) and retries, up to 3 times.

.PARAMETER Tag
    npm dist-tag used for publishing. For prereleases, defaults to PreId when
    supplied, otherwise 'next'. A prerelease is never sent to 'latest' unless
    -Tag latest is given explicitly.

.PARAMETER SkipTests
    Skip lint, test, and build entirely.

.PARAMETER SkipAuthCheck
    Skip the 'npm whoami' pre-flight check. Use for registries that do not
    implement whoami (e.g. GitHub Packages) or for token-less OIDC publishing.

.PARAMETER DryRun
    Validate the release and preview the npm publish payload without
    changing package files, committing, tagging, publishing, or pushing.

.PARAMETER Yes
    Non-interactive mode. Auto-confirms prompts. Safety stops (behind origin,
    sensitive files in the tarball, no OTP available) still abort.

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

  [ValidatePattern('^[A-Za-z0-9-]+\z')]
  [string]$PreId,

  [string]$Message,

  [ValidatePattern('^[0-9]{6}\z')]
  [string]$Otp,

  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._-]*\z')]
  [string]$Tag,

  [switch]$SkipTests,
  [switch]$SkipAuthCheck,
  [switch]$DryRun,
  [switch]$Yes,
  [switch]$NoPush
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$script:Stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
$script:PrereleaseBumps = @('prepatch', 'preminor', 'premajor', 'prerelease')

# Everything the script changes is recorded here so a failure at any point can
# print precise recovery commands (see Write-RecoveryHelp).
$script:Release = [pscustomobject]@{
  PackageName   = $null
  Registry      = $null
  Branch        = $null
  StartCommit   = $null
  Version       = $null
  TagName       = $null
  DistTag       = $null
  BumpAttempted = $false
  Bumped        = $false
  Published     = $false
  Completed     = $false
}
$script:RecoveryShown = $false

# ── UI helpers ──────────────────────────────────────────────────────
function Clear-ScreenSafe {
  # Clear-Host throws "The handle is invalid" when output is redirected (CI, pipes).
  try {
    if (-not [Console]::IsOutputRedirected) { Clear-Host }
  }
  catch {
    # Cosmetic only.
  }
}

function Write-Banner {
  $pkgName = 'Local Package'
  $pkgVersion = 'v0.0.0'
  $gitName = 'No remote'

  # Never let banner rendering hide the real pre-flight error.
  try {
    if (Test-CommandExists 'git') {
      $remote = Invoke-Native git @('remote', 'get-url', 'origin')
      $remoteUrl = Get-FirstLine $remote
      if ($remote.ExitCode -eq 0 -and $remoteUrl) {
        # Remote URLs may embed credentials (https://user:token@host/...). Never print them.
        $gitName = Format-Untrusted (Hide-UrlCredentials $remoteUrl)
      }
    }
  }
  catch {
    $gitName = 'Remote unavailable'
  }

  if (Test-Path -LiteralPath 'package.json') {
    try {
      $bannerPkg = Get-Content -LiteralPath 'package.json' -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
      $bannerName = Get-OptionalProperty $bannerPkg 'name'
      $bannerVersion = Get-OptionalProperty $bannerPkg 'version'
      # package.json is untrusted at this point: strip anything that is not printable ASCII.
      if ($bannerName) { $pkgName = Format-Untrusted ([string]$bannerName) }
      if ($bannerVersion) { $pkgVersion = 'v' + (Format-Untrusted ([string]$bannerVersion)) }
    }
    catch {
      # Detailed package validation happens later.
    }
  }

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
    # [int] would ROUND (1.6 min -> "2m"); Floor gives the real elapsed minutes.
    return '{0}m {1}s' -f [int][Math]::Floor($Span.TotalMinutes), $Span.Seconds
  }
  return '{0:N1}s' -f $Span.TotalSeconds
}

# ── Generic helpers ─────────────────────────────────────────────────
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

function Hide-UrlCredentials ([string]$Text) {
  # scheme://user:secret@host/...  ->  scheme://***@host/...
  if ([string]::IsNullOrEmpty($Text)) { return $Text }
  return [regex]::Replace($Text, '(?<=://)[^/@\s]+@', '***@')
}

function Confirm-Action {
  param([Parameter(Mandatory)][string]$Prompt, [switch]$DefaultYes)

  if ($Yes) { return $true }

  $suffix = if ($DefaultYes) { '(Y/n)' } else { '(y/N)' }
  $resp = Read-Host "   $Prompt $suffix"
  if ([string]::IsNullOrWhiteSpace($resp)) { return $DefaultYes.IsPresent }
  return ($resp.Trim() -match '^(y|yes)$')
}

function Get-SafeMessage ([string]$Text) {
  # The message travels via the environment, so quoting is not an issue, but it
  # still ends up in a commit and tag: keep it to one line of printable text.
  # \p{Cc} = control chars (CR/LF/TAB...), \p{Cf} = invisible/bidi-override chars.
  $clean = ($Text -replace '[\p{Cc}\p{Cf}]+', ' ').Trim()
  if ($clean.Length -gt 200) {
    $clean = $clean.Substring(0, 200)
    if ([char]::IsHighSurrogate($clean[$clean.Length - 1])) {
      $clean = $clean.Substring(0, $clean.Length - 1)
    }
    $clean = $clean.TrimEnd()
  }
  return $clean
}

function Read-Otp {
  # Hidden input; gives up after 3 bad entries so a closed stdin cannot loop forever.
  for ($attempt = 1; $attempt -le 3; $attempt++) {
    $secure = Read-Host -Prompt '   Enter the 6-digit npm OTP from your authenticator' -AsSecureString
    $plain = (New-Object System.Net.NetworkCredential('', $secure)).Password
    $value = ($plain -replace '\s', '')
    if ($value -match '^[0-9]{6}\z') { return $value }
    Write-Warn 'OTP must be exactly 6 digits. Try again.'
  }
  return $null
}

function Get-FirstLine ($Result) {
  # First non-blank line of a native command's stdout, trimmed (or $null).
  foreach ($line in @($Result.Output)) {
    $text = ([string]$line).Trim()
    if ($text) { return $text }
  }
  return $null
}

# ── Native command plumbing ─────────────────────────────────────────
# Why this exists: with $ErrorActionPreference = 'Stop', Windows PowerShell 5.1
# turns the first stderr line of `native 2>&1` into a terminating
# NativeCommandError (npm writes "npm notice" to stderr on every publish), and
# any native stdout that is not captured leaks into the calling function's
# output. Every native call therefore goes through here: stderr is never an
# error, output is always captured (and optionally echoed to the host), and the
# exit code comes back as data.
function Invoke-Native {
  [CmdletBinding()]
  param(
    [Parameter(Mandatory, Position = 0)][string]$FilePath,
    [Parameter(Position = 1)][string[]]$ArgumentList = @(),
    [switch]$Echo,
    [hashtable]$Environment = @{}
  )

  $ErrorActionPreference = 'Continue'
  $PSNativeCommandUseErrorActionPreference = $false   # PowerShell 7.3+ opt-in; keep it off here

  $stdout = New-Object 'System.Collections.Generic.List[string]'
  $stderr = New-Object 'System.Collections.Generic.List[string]'
  $both = New-Object 'System.Collections.Generic.List[string]'
  $saved = @{}
  $exitCode = $null

  try {
    # Temporary environment overrides (restored below). Secrets such as the OTP are
    # passed this way so they never appear in a process listing.
    foreach ($name in @($Environment.Keys)) {
      $saved[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
      [Environment]::SetEnvironmentVariable($name, [string]$Environment[$name], 'Process')
    }

    $global:LASTEXITCODE = $null
    & $FilePath @ArgumentList 2>&1 | ForEach-Object {
      $isError = $_ -is [System.Management.Automation.ErrorRecord]
      $line = "$_"
      if ($isError) { $stderr.Add($line) } else { $stdout.Add($line) }
      $both.Add($line)
      if ($Echo) { Write-Host $line }
    }
    $exitCode = $global:LASTEXITCODE
  }
  finally {
    foreach ($name in @($saved.Keys)) {
      [Environment]::SetEnvironmentVariable($name, $saved[$name], 'Process')
    }
  }

  if ($null -eq $exitCode) { $exitCode = 1 }
  return [pscustomobject]@{
    ExitCode    = [int]$exitCode
    Output      = $stdout.ToArray()   # stdout only
    ErrorOutput = $stderr.ToArray()   # stderr only
    AllOutput   = $both.ToArray()     # interleaved
  }
}

function Invoke-Step {
  # Runs a command with its output shown live, reports timing, returns $true/$false.
  param(
    [Parameter(Mandatory)][string]$FilePath,
    [Parameter(Mandatory)][string[]]$ArgumentList,
    [Parameter(Mandatory)][string]$FailMessage,
    [string]$SuccessMessage,
    [hashtable]$Environment = @{}
  )

  $sw = [System.Diagnostics.Stopwatch]::StartNew()
  $result = Invoke-Native -FilePath $FilePath -ArgumentList $ArgumentList -Echo -Environment $Environment
  $sw.Stop()

  if ($result.ExitCode -ne 0) {
    Write-Fail "$FailMessage (exit $($result.ExitCode))"
    return $false
  }

  if ($SuccessMessage) {
    Write-Success "$SuccessMessage ($(Format-Duration $sw.Elapsed))"
  }
  return $true
}

# ── Validation patterns ─────────────────────────────────────────────
# Strict allow-lists for every value that ends up as a command-line argument.
# On Windows npm is a .cmd shim, so cmd.exe re-parses its arguments; anything that
# comes from package.json, git or npm config is validated before it gets near one.
# [0-9] instead of \d (.NET's \d also matches non-ASCII digits) and \z instead of $
# ($ would accept a trailing newline).
$script:SemverPattern = '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?\z'
$script:PackageNamePattern = '^(?:@[A-Za-z0-9][A-Za-z0-9._~-]*/)?[A-Za-z0-9][A-Za-z0-9._~-]*\z'
$script:RegistryPattern = '^https?://[A-Za-z0-9._~:/+-]+\z'
$script:BranchPattern = '^[A-Za-z0-9][A-Za-z0-9_./-]*\z'
$script:TagPattern = '^[A-Za-z0-9][A-Za-z0-9._-]*\z'
# Dist-tags that look like a version or semver range ("1.2.3", "1.x", "v2") are rejected by npm.
$script:VersionLikeTagPattern = '^[vV]?([0-9]+|[xX*])(\.([0-9]+|[xX*])(\.([0-9]+|[xX*])([-+][0-9A-Za-z.+-]*)?)?)?\z'

# Paths that should never be in a published tarball.
$script:SensitivePattern = @'
(?ix)
  (^|/)\.env($|\.(?!example$|sample$|template$|dist$|defaults?$))
  |(^|/)\.npmrc$
  |(^|/)\.(aws|ssh|gnupg|docker|kube)(/|$)
  |(^|/)id_(rsa|dsa|ecdsa|ed25519)$
  |\.(pem|key|p12|pfx|jks|keystore|ppk|kdbx|tfstate)$
  |(^|/)(credentials|secrets?)\.(json|ya?ml|toml|ini|txt)$
'@

# ── Small utilities ─────────────────────────────────────────────────
function Stop-Release {
  param([Parameter(Mandatory)][string]$Message, [int]$Code = 1)
  Write-Fail $Message
  exit $Code
}

function Format-Untrusted ([string]$Text) {
  # Text from package.json / git / npm is shown to the user: drop anything that is
  # not printable ASCII so it cannot smuggle terminal escape sequences.
  if ([string]::IsNullOrEmpty($Text)) { return '' }
  return ($Text -replace '[^\x20-\x7E]', '?')
}

function Format-Size ($Bytes) {
  if ($null -eq $Bytes) { return '?' }
  return ('{0:N1} kB' -f ([double]$Bytes / 1024))
}

function Get-ErrorSummary ($Result) {
  foreach ($line in @($Result.AllOutput)) {
    $text = ([string]$line).Trim()
    if ($text) { return (Format-Untrusted (Hide-UrlCredentials $text)) }
  }
  return "exit code $($Result.ExitCode)"
}

function Get-GitEnv {
  # In non-interactive mode git must never block on a credential prompt.
  if ($Yes) { return @{ GIT_TERMINAL_PROMPT = '0' } }
  return @{}
}

function Get-NpmConfigValue ([string]$Key) {
  $result = Invoke-Native npm @('config', 'get', $Key)
  if ($result.ExitCode -ne 0) { return $null }
  $value = Get-FirstLine $result
  if (-not $value -or $value -in @('undefined', 'null')) { return $null }
  return $value
}

# ── Git helpers ─────────────────────────────────────────────────────
function Get-BranchSync {
  # Read-only: compares HEAD with origin's tip WITHOUT fetching, so it also works
  # in -DryRun and never rewrites local refs.
  param([Parameter(Mandatory)][string]$Branch)

  $ref = "refs/heads/$Branch"
  $remote = Invoke-Native git @('ls-remote', '--exit-code', 'origin', $ref) -Environment (Get-GitEnv)

  if ($remote.ExitCode -eq 2) {
    return [pscustomobject]@{ State = 'NoRemoteBranch'; Ahead = 0; Detail = '' }
  }
  if ($remote.ExitCode -ne 0) {
    return [pscustomobject]@{ State = 'Unknown'; Ahead = 0; Detail = (Get-ErrorSummary $remote) }
  }

  $remoteSha = $null
  foreach ($line in @($remote.Output)) {
    $parts = ([string]$line).Trim() -split '\s+'
    if ($parts.Count -ge 2 -and $parts[1] -ceq $ref) { $remoteSha = $parts[0]; break }
  }
  if (-not $remoteSha) {
    return [pscustomobject]@{ State = 'Unknown'; Ahead = 0; Detail = 'unexpected ls-remote output' }
  }

  $localSha = Get-FirstLine (Invoke-Native git @('rev-parse', 'HEAD'))
  if ($remoteSha -eq $localSha) {
    return [pscustomobject]@{ State = 'InSync'; Ahead = 0; Detail = '' }
  }

  # If origin's tip is not even in our object database, origin has commits we lack.
  $haveTip = Invoke-Native git @('cat-file', '-e', "${remoteSha}^{commit}")
  if ($haveTip.ExitCode -ne 0) {
    return [pscustomobject]@{ State = 'Behind'; Ahead = 0; Detail = '' }
  }

  $ancestor = Invoke-Native git @('merge-base', '--is-ancestor', $remoteSha, 'HEAD')
  if ($ancestor.ExitCode -eq 0) {
    $countText = Get-FirstLine (Invoke-Native git @('rev-list', '--count', "${remoteSha}..HEAD"))
    $count = 0
    [void][int]::TryParse([string]$countText, [ref]$count)
    return [pscustomobject]@{ State = 'Ahead'; Ahead = $count; Detail = '' }
  }

  # We have origin's tip but it is not in our history: behind or diverged.
  return [pscustomobject]@{ State = 'Behind'; Ahead = 0; Detail = '' }
}

# ── Registry helpers ────────────────────────────────────────────────
function Get-RegistryState {
  # 'Exists' | 'NotFound' | 'Unknown'. Network/auth failures are 'Unknown', never 'NotFound'.
  param(
    [Parameter(Mandatory)][string]$Spec,
    [Parameter(Mandatory)][string]$Registry
  )

  $result = Invoke-Native npm @('view', $Spec, 'version', '--registry', $Registry)
  if ($result.ExitCode -eq 0) {
    if (Get-FirstLine $result) { return 'Exists' }
    return 'NotFound'
  }
  $text = $result.AllOutput -join [Environment]::NewLine
  if ($text -match '(?i)\bE404\b|\bETARGET\b|No match found for version|is not in this registry') {
    return 'NotFound'
  }
  return 'Unknown'
}

function Get-PreviewVersion {
  # Runs the REAL `npm version` in a scratch directory that contains only a copy of
  # package.json, then reads the result. (Do not rely on `npm version --dry-run`:
  # npm 10 still rewrites package.json under --dry-run, and other versions do not,
  # so its behaviour is not something to build a preview on.) No lockfile is copied
  # (it cannot change the computed version) and no .npmrc (it may hold tokens).
  param(
    [Parameter(Mandatory)][string]$BumpType,
    [string]$PrereleaseId
  )

  $previewDir = Join-Path ([System.IO.Path]::GetTempPath()) ('npm-release-preview-' + [guid]::NewGuid().ToString('N'))

  try {
    New-Item -ItemType Directory -Path $previewDir -Force | Out-Null
    Copy-Item -LiteralPath 'package.json' -Destination (Join-Path $previewDir 'package.json') -Force

    $previewArgs = @('version', $BumpType, '--ignore-scripts', '--no-git-tag-version', '--no-commit-hooks')
    if ($PrereleaseId) { $previewArgs += @('--preid', $PrereleaseId) }

    Push-Location -LiteralPath $previewDir
    try {
      $result = Invoke-Native npm $previewArgs
    }
    finally {
      Pop-Location
    }
    if ($result.ExitCode -ne 0) {
      throw "npm version failed in a scratch copy ($(Get-ErrorSummary $result))."
    }

    $previewPkg = Get-Content -LiteralPath (Join-Path $previewDir 'package.json') -Raw -ErrorAction Stop |
    ConvertFrom-Json -ErrorAction Stop
    return [string](Get-OptionalProperty $previewPkg 'version')
  }
  finally {
    Remove-Item -LiteralPath $previewDir -Recurse -Force -ErrorAction SilentlyContinue
  }
}

function Get-DefaultPrereleaseTag {
  param(
    [Parameter(Mandatory)][string]$Version,
    [string]$PrereleaseId
  )

  if ($PrereleaseId) { return $PrereleaseId }
  # 1.0.0-beta.3 -> 'beta'; 1.0.1-0 -> 'next'
  if ($Version -match '^[0-9]+\.[0-9]+\.[0-9]+-([A-Za-z][0-9A-Za-z-]*)') { return $Matches[1] }
  return 'next'
}

# ── Failure recovery ────────────────────────────────────────────────
function Write-RecoveryHelp {
  # Called from the script's `finally`, so it also runs after `exit`, errors and Ctrl+C.
  $r = $script:Release
  if ($script:RecoveryShown -or $r.Completed -or -not $r.BumpAttempted) { return }
  $script:RecoveryShown = $true

  $pushCmd = "git push origin refs/heads/$($r.Branch):refs/heads/$($r.Branch) refs/tags/$($r.TagName)"

  Write-Header 'Recovery'

  if ($r.Published) {
    Write-Warn "v$($r.Version) IS on the registry, but the release did not finish."
    Write-Info 'Never publish this version again. Finish by pushing the release commit and tag:'
    Write-Info "  $pushCmd"
    Write-Info '  (branch protection? push the tag, and open a PR for the release commit)'
    return
  }

  if (-not $r.Bumped) {
    Write-Warn 'The version bump did not finish cleanly. Check what changed:'
    Write-Info '  git status'
    Write-Info '  git log --oneline -3'
    Write-Info "Restore the pre-release state (only if nothing else was committed since): git reset --hard $($r.StartCommit)"
    Write-Info "  and, if it was created: git tag -d $($r.TagName)"
    return
  }

  $tagArg = if ($r.DistTag) { " --tag $($r.DistTag)" } else { '' }
  Write-Warn "The release commit and tag '$($r.TagName)' exist locally, but v$($r.Version) is NOT confirmed published."
  Write-Info "1. Check the registry:  npm view $($r.PackageName)@$($r.Version) version --registry $($r.Registry)"
  Write-Info "2. Not there yet - retry the publish (npm prompts for the OTP):  npm publish$tagArg"
  Write-Info '   ...or discard the local release instead:'
  Write-Info "     git tag -d $($r.TagName)"
  Write-Info "     git reset --hard $($r.StartCommit)"
  Write-Info "3. Already there - do NOT publish again, just push:  $pushCmd"
}

function Write-SummaryRow ([string]$Label, [string]$Value) {
  Write-Host ('   {0,-10} ' -f $Label) -NoNewline -ForegroundColor DarkGray
  Write-Host $Value -ForegroundColor White
}

# ── Main ─────────────────────────────────────────────────────────────
try {
  Clear-ScreenSafe
  Write-Banner

  # 1. Environment & pre-flight -----------------------------------------------
  Write-Header 'Pre-flight Checks'

  foreach ($cmd in @('git', 'npm')) {
    if (-not (Test-CommandExists $cmd)) {
      Stop-Release "'$cmd' is not installed or not on PATH."
    }
  }

  Write-Step 'Verifying Git repository...'
  $inside = Invoke-Native git @('rev-parse', '--is-inside-work-tree')
  if ($inside.ExitCode -ne 0) {
    Stop-Release 'Current directory is not a Git repository.'
  }

  $repoRoot = Get-FirstLine (Invoke-Native git @('rev-parse', '--show-toplevel'))
  if ($repoRoot) { Set-Location -LiteralPath $repoRoot }

  $branchResult = Invoke-Native git @('symbolic-ref', '--short', '-q', 'HEAD')
  $branch = Get-FirstLine $branchResult
  if ($branchResult.ExitCode -ne 0 -or -not $branch) {
    Stop-Release 'Detached HEAD state - check out a branch before releasing.'
  }
  if ($branch -notmatch $script:BranchPattern) {
    Stop-Release "Branch name '$(Format-Untrusted $branch)' contains unusual characters; refusing to release from it."
  }

  $headSha = Get-FirstLine (Invoke-Native git @('rev-parse', '--verify', '-q', 'HEAD'))
  if (-not $headSha) {
    Stop-Release 'This repository has no commits yet.'
  }

  # npm version creates a commit and a tag; without an identity that fails halfway through.
  $ident = Invoke-Native git @('var', 'GIT_COMMITTER_IDENT')
  if ($ident.ExitCode -ne 0) {
    Stop-Release 'Git has no committer identity, so the release commit and tag would fail. Set one with: git config user.name "Your Name"; git config user.email you@example.com'
  }

  $originResult = Invoke-Native git @('remote', 'get-url', 'origin')
  $originUrl = Get-FirstLine $originResult
  if ($originResult.ExitCode -ne 0 -or -not $originUrl) {
    Stop-Release "No 'origin' remote configured. Add one with: git remote add origin <url>"
  }
  Write-Info "Remote: $(Hide-UrlCredentials $originUrl)"
  if ($originUrl -match '^https?://[^/@\s]+@') {
    Write-Warn 'The origin URL embeds credentials (stored in plain text in .git/config). Prefer SSH or a credential helper.'
  }

  if ($branch -notin @('main', 'master')) {
    Write-Warn "Releasing from '$branch', not main/master."
    if (-not (Confirm-Action 'Continue?')) { Stop-Release 'Aborted by user.' }
  }

  Write-Step "Checking sync with origin/$branch..."
  $sync = Get-BranchSync -Branch $branch
  switch ($sync.State) {
    'InSync' {
      Write-Success "Local branch matches origin/$branch."
    }
    'Ahead' {
      Write-Warn "Local branch is $($sync.Ahead) commit(s) ahead of origin/$branch; they will be pushed together with the release."
    }
    'NoRemoteBranch' {
      Write-Info "origin/$branch does not exist yet - the release push will create it."
    }
    'Behind' {
      # Publishing from a stale branch and then failing the push leaves npm and git out of step.
      Stop-Release "origin/$branch has commits that are not in your local branch (behind or diverged). Integrate them first, e.g. git pull --rebase origin $branch"
    }
    default {
      Stop-Release "Could not read origin/$branch ($($sync.Detail)). Check your network and credentials, then retry."
    }
  }

  Write-Step 'Checking working tree...'
  $status = Invoke-Native git @('status', '--porcelain')
  if ($status.ExitCode -ne 0) {
    Stop-Release "git status failed ($(Get-ErrorSummary $status))."
  }
  if (@($status.Output).Count -gt 0) {
    Write-Fail 'Working tree is not clean. Commit or stash all changes before releasing.'
    Write-Host ($status.Output -join [Environment]::NewLine) -ForegroundColor DarkGray
    exit 1
  }

  # 2. Package inspection -------------------------------------------------------
  Write-Header 'Package Inspection'
  if (-not (Test-Path -LiteralPath 'package.json')) {
    Stop-Release 'package.json not found in the repository root.'
  }

  try {
    $rawPkg = Get-Content -LiteralPath 'package.json' -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
  }
  catch {
    Stop-Release "package.json is not valid JSON: $($_.Exception.Message)"
  }

  $pkgName = [string](Get-OptionalProperty $rawPkg 'name')
  $pkgVersion = [string](Get-OptionalProperty $rawPkg 'version')

  if ([string]::IsNullOrWhiteSpace($pkgName)) {
    Stop-Release "package.json is missing a 'name' field."
  }
  if ([string]::IsNullOrWhiteSpace($pkgVersion)) {
    Stop-Release "package.json is missing a 'version' field."
  }
  if ($pkgName.Length -gt 214 -or $pkgName -notmatch $script:PackageNamePattern) {
    Stop-Release "Package name '$(Format-Untrusted $pkgName)' is not a valid npm package name."
  }
  if ($pkgVersion -notmatch $script:SemverPattern) {
    Stop-Release "Version '$(Format-Untrusted $pkgVersion)' in package.json is not valid semver."
  }

  $isScoped = $pkgName.StartsWith('@', [System.StringComparison]::Ordinal)
  Write-Success "Found package: $pkgName (v$pkgVersion)"

  if ([bool](Get-OptionalProperty $rawPkg 'private')) {
    Stop-Release "Package '$pkgName' is marked 'private' and cannot be published to npm."
  }

  if (-not (Get-OptionalProperty $rawPkg 'files') -and -not (Test-Path -LiteralPath '.npmignore')) {
    Write-Warn 'No "files" field and no .npmignore - npm falls back to .gitignore and may include more than intended.'
  }

  if ($PreId -and $Bump -notin $script:PrereleaseBumps) {
    Stop-Release "-PreId can only be used with a prerelease bump type: $($script:PrereleaseBumps -join ', ')."
  }

  $publishConfig = Get-OptionalProperty $rawPkg 'publishConfig'
  $configuredAccess = Get-OptionalProperty $publishConfig 'access'
  $configuredTag = Get-OptionalProperty $publishConfig 'tag'
  $configuredRegistry = Get-OptionalProperty $publishConfig 'registry'

  if ($configuredAccess) {
    if ("$configuredAccess" -notin @('public', 'restricted')) {
      Stop-Release "publishConfig.access must be 'public' or 'restricted'."
    }
    Write-Info "Using package publishConfig.access='$configuredAccess'."
  }
  if ($configuredTag -and "$configuredTag" -notmatch $script:TagPattern) {
    Stop-Release 'publishConfig.tag contains unexpected characters.'
  }

  # The script relies on `npm version` creating a commit and a tag.
  if ((Get-NpmConfigValue 'git-tag-version') -eq 'false') {
    Stop-Release 'npm is configured with git-tag-version=false (see .npmrc), so npm version would not create the release commit and tag.'
  }

  # 3. Registry & authentication ------------------------------------------------
  # Mirror npm's own precedence: a scope registry (@scope:registry) beats
  # publishConfig.registry, which beats the plain `registry` setting.
  $registry = $null
  $registrySource = 'npm config'
  if ($isScoped) {
    $scope = $pkgName.Substring(0, $pkgName.IndexOf('/'))
    $scopedRegistry = Get-NpmConfigValue "${scope}:registry"
    if ($scopedRegistry) {
      $registry = $scopedRegistry
      $registrySource = "npm config ${scope}:registry"
    }
  }
  if (-not $registry -and $configuredRegistry) {
    $registry = [string]$configuredRegistry
    $registrySource = 'package.json publishConfig'
  }
  if (-not $registry) { $registry = Get-NpmConfigValue 'registry' }
  if (-not $registry) {
    Stop-Release 'Could not determine the npm registry.'
  }

  $registry = $registry.Trim()
  if ($registry -notmatch $script:RegistryPattern) {
    Stop-Release "Registry '$(Hide-UrlCredentials (Format-Untrusted $registry))' is not a plain http(s) URL. Credentials and special characters are not allowed in it (tokens belong in .npmrc as //host/:_authToken)."
  }

  if ($registrySource -eq 'package.json publishConfig') {
    $userRegistry = Get-NpmConfigValue 'registry'
    if ($userRegistry -and $userRegistry.TrimEnd('/') -ne $registry.TrimEnd('/')) {
      Write-Warn 'package.json publishConfig.registry overrides your npm registry:'
      Write-Info "  your config : $userRegistry"
      Write-Info "  publish to  : $registry"
      if (-not (Confirm-Action 'Publish to the registry from package.json?' -DefaultYes)) {
        Stop-Release 'Aborted by user.'
      }
    }
  }

  if ($registry -match '^http://' -and $registry -notmatch '^http://(localhost|127\.0\.0\.1)(:[0-9]+)?(/|\z)') {
    Write-Warn 'This registry uses plain HTTP - your npm token would travel unencrypted.'
    if (-not (Confirm-Action 'Continue anyway?')) { Stop-Release 'Aborted by user.' }
  }

  Write-Step 'Checking npm authentication...'
  if ($SkipAuthCheck) {
    Write-Warn 'Skipping npm whoami (-SkipAuthCheck).'
    $npmUser = '(not checked)'
  }
  else {
    $whoami = Invoke-Native npm @('whoami', '--registry', $registry)
    $npmUser = Get-FirstLine $whoami
    if ($whoami.ExitCode -ne 0 -or -not $npmUser) {
      if ($DryRun) {
        Write-Warn "[DryRun] Not logged in to npm at $registry - a real release would stop here."
        $npmUser = '(not logged in)'
      }
      else {
        Stop-Release "Not logged into npm at $registry. Run 'npm login --registry $registry' and try again (or use -SkipAuthCheck if this registry has no whoami endpoint)."
      }
    }
    else {
      $npmUser = Format-Untrusted $npmUser
      Write-Success "Authenticated to npm as '$npmUser'."
    }
  }
  Write-Info "Registry: $registry ($registrySource)"

  # 4. Release plan -------------------------------------------------------------
  # Everything that could make the release fail halfway is checked here, before any
  # build runs and before the first file or ref is changed.
  Write-Header 'Release Plan'

  try {
    $newVersion = Get-PreviewVersion -BumpType $Bump -PrereleaseId $PreId
  }
  catch {
    Stop-Release "Could not calculate the next version: $($_.Exception.Message)"
  }
  if ($newVersion -notmatch $script:SemverPattern) {
    Stop-Release "npm computed an unexpected version '$(Format-Untrusted $newVersion)'."
  }
  $isPrerelease = $newVersion -match '^[0-9]+\.[0-9]+\.[0-9]+-'

  $tagPrefix = 'v'
  $prefixResult = Invoke-Native npm @('config', 'get', 'tag-version-prefix')
  if ($prefixResult.ExitCode -eq 0 -and @($prefixResult.Output).Count -ge 1) {
    $prefixLine = [string]@($prefixResult.Output)[0]
    $tagPrefix = $prefixLine.Trim()
  }
  if ($tagPrefix -notmatch '^[A-Za-z0-9._/-]*\z') {
    Stop-Release 'npm config tag-version-prefix contains unexpected characters.'
  }
  $tagName = "$tagPrefix$newVersion"

  Write-Step "Checking that tag '$tagName' is free..."
  $localTag = Invoke-Native git @('rev-parse', '-q', '--verify', "refs/tags/${tagName}")
  if ($localTag.ExitCode -eq 0) {
    Stop-Release "Git tag '$tagName' already exists locally. Delete it, or choose a different bump."
  }
  $remoteTag = Invoke-Native git @('ls-remote', '--exit-code', '--tags', 'origin', "refs/tags/${tagName}") -Environment (Get-GitEnv)
  if ($remoteTag.ExitCode -eq 0) {
    Stop-Release "Git tag '$tagName' already exists on origin."
  }
  elseif ($remoteTag.ExitCode -ne 2) {
    Write-Warn "Could not check origin for an existing '$tagName' tag ($(Get-ErrorSummary $remoteTag))."
  }

  Write-Step "Checking that $pkgName@$newVersion is not already published..."
  $versionState = Get-RegistryState -Spec "$pkgName@$newVersion" -Registry $registry
  switch ($versionState) {
    'Exists' { Stop-Release "$pkgName@$newVersion already exists on $registry. Choose a different bump." }
    'NotFound' { Write-Success 'Version number is free on the registry.' }
    default { Write-Warn 'Could not verify this against the registry (unreachable or restricted); npm will still refuse a duplicate.' }
  }

  if ($isScoped -and -not $configuredAccess) {
    if ((Get-RegistryState -Spec $pkgName -Registry $registry) -eq 'NotFound') {
      Write-Warn 'First publish of a scoped package is private ("restricted") by default and fails on free accounts.'
      Write-Info 'If it should be public, add  "publishConfig": { "access": "public" }  to package.json.'
    }
  }

  # Dist-tag: explicit -Tag, else publishConfig.tag, else a safe default for prereleases.
  # A prerelease only ever lands on 'latest' when -Tag latest was requested explicitly.
  $distTag = $null
  if ($Tag) {
    $distTag = $Tag
  }
  elseif ($configuredTag -and -not ($isPrerelease -and "$configuredTag" -eq 'latest')) {
    $distTag = [string]$configuredTag
    Write-Info "Using package publishConfig.tag='$distTag'."
  }
  elseif ($isPrerelease) {
    $distTag = Get-DefaultPrereleaseTag -Version $newVersion -PrereleaseId $PreId
    if ($configuredTag) {
      Write-Warn "publishConfig.tag is 'latest' but v$newVersion is a prerelease; using '$distTag' instead."
    }
    else {
      Write-Info "Prerelease detected; using npm dist-tag '$distTag'."
    }
  }

  if ($distTag) {
    if ($distTag -match $script:VersionLikeTagPattern) {
      Stop-Release "Dist-tag '$distTag' looks like a version or semver range, which npm rejects. Choose another -Tag."
    }
    if ($isPrerelease -and $distTag -eq 'latest') {
      Write-Warn "v$newVersion is a prerelease but would be published to 'latest' - every plain 'npm install' would pick it up."
      if (-not (Confirm-Action 'Publish this prerelease to latest?')) { Stop-Release 'Aborted by user.' }
    }
  }

  if ($Bump -in @('major', 'premajor')) {
    Write-Warn "'$Bump' is a breaking-change release."
  }

  $distTagLabel = if ($distTag) { $distTag } else { 'latest (npm default)' }
  Write-Host ''
  Write-Info "package   : $pkgName"
  Write-Info "version   : v$pkgVersion → v$newVersion ($Bump)"
  Write-Info "git tag   : $tagName"
  Write-Info "dist-tag  : $distTagLabel"
  Write-Info "registry  : $registry"
  Write-Info "branch    : $branch"

  # 5. Lint, test & build -------------------------------------------------------
  Write-Header 'Build & Validation'
  if ($SkipTests) {
    Write-Warn 'Skipping lint, tests, and build (-SkipTests).'
  }
  else {
    $scripts = Get-OptionalProperty $rawPkg 'scripts'
    $lintScript = [string](Get-OptionalProperty $scripts 'lint')
    $testScript = [string](Get-OptionalProperty $scripts 'test')
    $buildScript = [string](Get-OptionalProperty $scripts 'build')

    if ($lintScript) {
      Write-Step 'Running linter...'
      $ok = Invoke-Step -FilePath 'npm' -ArgumentList @('run', 'lint') `
        -FailMessage 'Lint failed. Aborting release.' -SuccessMessage 'Lint passed'
      if (-not $ok) { exit 1 }
    }
    else {
      Write-Info "No 'lint' script found. Skipping."
    }

    if (-not $testScript) {
      Write-Info "No 'test' script found. Skipping."
    }
    elseif ($testScript -match 'no test specified') {
      Write-Warn "The 'test' script is npm's init placeholder; skipping it."
    }
    else {
      Write-Step 'Running test suite...'
      $ok = Invoke-Step -FilePath 'npm' -ArgumentList @('test') `
        -FailMessage 'Tests failed. Aborting release.' -SuccessMessage 'Tests passed'
      if (-not $ok) { exit 1 }
    }

    if ($buildScript) {
      Write-Step 'Building package...'
      $ok = Invoke-Step -FilePath 'npm' -ArgumentList @('run', 'build') `
        -FailMessage 'Build failed. Aborting release.' -SuccessMessage 'Build successful'
      if (-not $ok) { exit 1 }
    }
    else {
      Write-Info "No 'build' script found. Skipping."
    }

    # npm version refuses to run when tracked files changed (untracked files are fine),
    # and by then the release would already be half-started: catch it here.
    $dirty = Invoke-Native git @('status', '--porcelain', '--untracked-files=no')
    if (@($dirty.Output).Count -gt 0) {
      Write-Fail 'Lint/test/build modified tracked files, and npm version needs a clean tree:'
      Write-Host ($dirty.Output -join [Environment]::NewLine) -ForegroundColor DarkGray
      Write-Info 'Commit those changes (or stop the script that writes them) and re-run.'
      exit 1
    }
  }

  # 6. Package contents ---------------------------------------------------------
  Write-Header 'Package Contents'
  $pack = Invoke-Native npm @('pack', '--dry-run', '--json', '--ignore-scripts')
  $packEntry = $null
  if ($pack.ExitCode -eq 0) {
    try {
      $packParsed = ($pack.Output -join [Environment]::NewLine) | ConvertFrom-Json -ErrorAction Stop
      $packEntry = @($packParsed)[0]
    }
    catch {
      $packEntry = $null
    }
  }

  if ($null -eq $packEntry) {
    Write-Warn 'Could not inspect the tarball (npm pack --dry-run failed or returned unexpected output); skipping the content check.'
  }
  else {
    $packPaths = @(
      Get-OptionalProperty $packEntry 'files' |
      Where-Object { $null -ne $_ } |
      ForEach-Object { [string](Get-OptionalProperty $_ 'path') } |
      Where-Object { $_ }
    )
    $packedText = Format-Size (Get-OptionalProperty $packEntry 'size')
    $unpackedText = Format-Size (Get-OptionalProperty $packEntry 'unpackedSize')
    Write-Success "Tarball: $($packPaths.Count) files, $packedText packed, $unpackedText unpacked"

    $sensitive = @($packPaths | Where-Object { $_ -match $script:SensitivePattern })
    if ($sensitive.Count -gt 0) {
      Write-Fail 'The tarball would include files that look like secrets or credentials:'
      foreach ($leak in ($sensitive | Select-Object -First 20)) {
        Write-Host "     $(Format-Untrusted $leak)" -ForegroundColor Red
      }
      if ($sensitive.Count -gt 20) {
        Write-Host "     ... and $($sensitive.Count - 20) more" -ForegroundColor Red
      }
      Write-Info 'Narrow the "files" field in package.json, or add them to .npmignore, then re-run.'
      if ($DryRun) {
        Write-Warn '[DryRun] A real release would stop here.'
      }
      elseif ($Yes) {
        Stop-Release 'Refusing to publish them in non-interactive mode.'
      }
      elseif (-not (Confirm-Action 'Publish them anyway?')) {
        Stop-Release 'Aborted by user.'
      }
    }
  }

  # 7. Version bump -------------------------------------------------------------
  Write-Header 'Version Release'

  if (-not $Message -and -not $Yes -and -not $DryRun) {
    $Message = Read-Host "💬 Enter release message (short) [default: $Bump bump]"
  }
  $safeMessage = Get-SafeMessage $Message
  if ([string]::IsNullOrWhiteSpace($safeMessage)) { $safeMessage = "$Bump bump" }
  # npm replaces %s with the new version. The text reaches npm through the
  # environment (npm_config_message), never through the command line.
  $commitMessage = "release: %s - $safeMessage"

  if (-not $DryRun) {
    Write-Host ''
    if (-not (Confirm-Action "Release $pkgName v$newVersion to $registry now?")) {
      Stop-Release 'Aborted by user.'
    }
  }

  $versionArgs = @('version', $Bump)
  if ($PreId) { $versionArgs += @('--preid', $PreId) }

  Write-Step "Preparing $Bump version..."
  if ($DryRun) {
    Write-Info "[DryRun] npm $($versionArgs -join ' ')   (commit message passed via npm_config_message)"
    Write-Success "Would bump v$pkgVersion → v$newVersion and create tag $tagName"
  }
  else {
    # Record everything the recovery help needs BEFORE the first change is made.
    $script:Release.PackageName = $pkgName
    $script:Release.Registry = $registry
    $script:Release.Branch = $branch
    $script:Release.Version = $newVersion
    $script:Release.TagName = $tagName
    $script:Release.DistTag = $distTag
    $script:Release.StartCommit = Get-FirstLine (Invoke-Native git @('rev-parse', 'HEAD'))
    $script:Release.BumpAttempted = $true

    $bumped = Invoke-Step -FilePath 'npm' -ArgumentList $versionArgs `
      -Environment @{ npm_config_message = $commitMessage } `
      -FailMessage 'Failed to bump version.' -SuccessMessage 'Version bumped'
    if (-not $bumped) { exit 1 }
    $script:Release.Bumped = $true

    # Never publish something other than what was planned and tagged.
    $newPkg = Get-Content -LiteralPath 'package.json' -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop
    $actualVersion = [string](Get-OptionalProperty $newPkg 'version')
    if ($actualVersion -ne $newVersion) {
      Stop-Release "package.json says v$(Format-Untrusted $actualVersion) after the bump, but v$newVersion was planned. Not publishing."
    }
    $tagCheck = Invoke-Native git @('rev-parse', '-q', '--verify', "refs/tags/${tagName}")
    if ($tagCheck.ExitCode -ne 0) {
      Stop-Release "npm did not create the expected git tag '$tagName'. Not publishing."
    }
    Write-Success "v$pkgVersion → v$newVersion"
  }

  # 8. Publish ------------------------------------------------------------------
  Write-Header 'Publishing'
  $publishArgs = @('publish')

  # No --access flag is forced here, so an existing scoped package cannot have its
  # access level changed silently; package.json's publishConfig.access still applies.
  if ($distTag) { $publishArgs += @('--tag', $distTag) }
  if ($DryRun) { $publishArgs += '--dry-run' }

  # The OTP goes through the environment so it never appears in a process listing.
  $publishEnv = @{}
  if ($Otp) { $publishEnv['npm_config_otp'] = $Otp }

  if ($DryRun) {
    Write-Info "[DryRun] package.json is not bumped, so npm reports v$pkgVersion below instead of v$newVersion."
  }
  Write-Step "Publishing to $registry ..."

  $published = $false
  $otpPrompts = 0
  while ($true) {
    $publishResult = Invoke-Native npm $publishArgs -Echo -Environment $publishEnv
    if ($publishResult.ExitCode -eq 0) { $published = $true; break }

    $needsOtp = ($publishResult.AllOutput -join [Environment]::NewLine) -match '(?i)\bEOTP\b|one-time password'
    if (-not $needsOtp -or $DryRun) { break }

    if ($Yes) {
      Write-Warn 'npm requires a valid one-time password, and non-interactive mode cannot prompt for one (pass -Otp, or publish with an automation token).'
      break
    }
    if ($otpPrompts -ge 3) { break }
    $otpPrompts++

    Write-Warn 'npm requires a one-time password (2FA) for this publish.'
    $freshOtp = Read-Otp
    if (-not $freshOtp) { break }
    $publishEnv['npm_config_otp'] = $freshOtp
    Write-Step 'Retrying npm publish with the supplied OTP...'
  }

  if (-not $published) {
    Write-Fail "Failed to publish to npm. (exit $($publishResult.ExitCode))"
    if (-not $DryRun) {
      # Did the registry accept it despite the error (e.g. a dropped connection)?
      switch (Get-RegistryState -Spec "$pkgName@$newVersion" -Registry $registry) {
        'Exists' {
          $script:Release.Published = $true
          Write-Warn 'The registry reports this version as published, despite the error above.'
        }
        'NotFound' {
          Write-Warn 'The registry does not have this version: nothing was published.'
        }
        default {
          Write-Warn 'Could not confirm whether the version reached the registry.'
        }
      }
    }
    exit 1
  }

  if ($DryRun) {
    Write-Success 'Publish preview completed.'
  }
  else {
    $script:Release.Published = $true
    Write-Success 'Published successfully.'
  }

  # 9. Push to git --------------------------------------------------------------
  # Explicit refs: the branch plus exactly this release's tag (no --follow-tags,
  # which would also push every other unpushed annotated tag).
  Write-Header 'Git Sync'
  $pushArgs = @('push', 'origin', "refs/heads/${branch}:refs/heads/${branch}", "refs/tags/${tagName}")
  if ($NoPush) {
    Write-Warn 'Skipping git push (-NoPush). Push manually when ready:'
    Write-Info "git $($pushArgs -join ' ')"
  }
  elseif ($DryRun) {
    Write-Info "[DryRun] git $($pushArgs -join ' ')"
  }
  else {
    Write-Step "Pushing commit and tag to origin/$branch..."
    $pushed = Invoke-Step -FilePath 'git' -ArgumentList $pushArgs -Environment (Get-GitEnv) `
      -FailMessage 'Failed to push to remote.' -SuccessMessage 'Pushed'
    if (-not $pushed) {
      Write-Warn "Package v$newVersion is published, but the Git push failed."
      exit 1
    }
  }

  # 10. Summary -----------------------------------------------------------------
  $script:Release.Completed = $true
  Write-Header 'Done'
  $elapsed = Format-Duration $script:Stopwatch.Elapsed
  if ($DryRun) {
    Write-Success 'Dry-run completed successfully. No release side effects were made. 🔎'
  }
  else {
    Write-Success 'Release completed successfully! 🎉'
  }

  Write-Host ''
  Write-SummaryRow 'package'  $pkgName
  Write-SummaryRow 'version'  "v$pkgVersion → v$newVersion"
  Write-SummaryRow 'git tag'  $tagName
  Write-SummaryRow 'dist-tag' $distTagLabel
  Write-SummaryRow 'branch'   $branch
  Write-SummaryRow 'registry' $registry
  Write-SummaryRow 'time'     $elapsed
  Write-Host ''
  exit 0

}
catch {
  Write-Fail "Unexpected error: $($_.Exception.Message)"
  if ($VerbosePreference -ne 'SilentlyContinue') { Write-Info ([string]$_.ScriptStackTrace) }
  exit 1
}
finally {
  # Runs after `exit`, errors and Ctrl+C alike, so a half-finished release always
  # ends with the exact commands to finish or undo it.
  try { Write-RecoveryHelp } catch { Write-Warn 'Could not print recovery instructions.' }
  [Console]::ResetColor()
}