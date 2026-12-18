<#
.SYNOPSIS
    Defensive release and publish pipeline for @kennejunior/liquidglass.

.DESCRIPTION
    Validates the repository and package metadata, creates a temporary detached
    Git worktree, runs the package-specific quality checks and library build in
    that isolated worktree, previews the exact npm package payload, and then
    publishes it. The real repository receives the version changes, release
    commit, and annotated tag only after npm confirms the publish succeeded.

    DryRun uses the same isolated validation/build/pack flow and npm publish
    --dry-run. It does not fetch Git refs, change the real working tree, create
    commits/tags, or publish. Temporary worktree data is removed on exit.

    This script intentionally passes --ignore-scripts to pack/publish. It runs
    the known LiquidGlass checks/build explicitly, preventing a second or
    unexpected prepare/prepack/prepublish lifecycle execution during publish.
    If additional publish lifecycle hooks are added to package.json, the script
    stops and asks for an explicit review instead of silently skipping them.

.REQUIREMENTS
    PowerShell 7.2+, Git, Node.js 22.6+, npm, and an existing node_modules
    directory. Node.js 22.6+ is required by this package's test command, which
    uses --experimental-strip-types.

.EXAMPLE
    ./release.ps1 -DryRun

.EXAMPLE
    ./release.ps1 -Bump minor -Message "add new glass surface options"

.EXAMPLE
    ./release.ps1 -Bump prerelease -PreId beta -Tag beta

.EXAMPLE
    ./release.ps1 -NoPush

.EXAMPLE
    ./release.ps1 -Bump patch -Yes
#>
[CmdletBinding()]
param(
    [ValidateSet('patch', 'minor', 'major', 'prepatch', 'preminor', 'premajor', 'prerelease')]
    [string]$Bump = 'patch',

    [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9.-]*$')]
    [string]$PreId,

    [string]$Message,

    [string]$Otp,

    [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9.-]*$')]
    [string]$Tag,

    [string]$Registry,

    [switch]$SkipTests,
    [switch]$DryRun,
    [switch]$Yes,
    [switch]$NoPush
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

if ($PSVersionTable.PSVersion.Major -lt 7 -or
    ($PSVersionTable.PSVersion.Major -eq 7 -and $PSVersionTable.PSVersion.Minor -lt 2)) {
    throw 'PowerShell 7.2 or newer is required.'
}

# PowerShell 7 can optionally turn native stderr output into terminating
# PowerShell errors. Native commands report failure through their exit code,
# so keep stderr capturable and evaluate $LASTEXITCODE instead.
$PSNativeCommandUseErrorActionPreference = $false

$script:PackageName = '@kennejunior/liquidglass'
$script:Stopwatch = [System.Diagnostics.Stopwatch]::StartNew()
$script:RepoRoot = $null
$script:StagePath = $null
$script:StageCreated = $false
$script:Published = $false
$script:NewVersion = $null
$script:ReleaseTag = $null
$script:Branch = $null
$script:RegistryUrl = $null
$script:OriginalManifestFiles = @('package.json', 'package-lock.json', 'npm-shrinkwrap.json')
$script:ManifestFilesToCommit = @()

# On Windows, use npm.cmd so execution-policy restrictions on npm.ps1 do not
# block the release script. On Unix-like systems, use npm from PATH.
if ($env:OS -eq 'Windows_NT' -and (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
    $script:NpmCommand = 'npm.cmd'
} else {
    $script:NpmCommand = 'npm'
}

function Write-Header {
    param([Parameter(Mandatory)][string]$Text)
    Write-Host "`n🚀 $Text" -ForegroundColor Cyan
    Write-Host ('─' * 54) -ForegroundColor DarkGray
}

function Write-Step {
    param([Parameter(Mandatory)][string]$Text)
    Write-Host "➡️  $Text" -ForegroundColor Blue
}

function Write-Success {
    param([Parameter(Mandatory)][string]$Text)
    Write-Host "✅  $Text" -ForegroundColor Green
}

function Write-Warn {
    param([Parameter(Mandatory)][string]$Text)
    Write-Host "⚠️  $Text" -ForegroundColor Yellow
}

function Write-Fail {
    param([Parameter(Mandatory)][string]$Text)
    Write-Host "❌  $Text" -ForegroundColor Red
}

function Write-Info {
    param([Parameter(Mandatory)][string]$Text)
    Write-Host "   $Text" -ForegroundColor DarkGray
}

function Format-Duration {
    param([Parameter(Mandatory)][TimeSpan]$Span)
    if ($Span.TotalMinutes -ge 1) {
        return '{0}m {1}s' -f [int]$Span.TotalMinutes, $Span.Seconds
    }
    return '{0:N1}s' -f $Span.TotalSeconds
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

function Read-JsonFile {
    param([Parameter(Mandatory)][string]$Path)

    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        throw "Required file not found: $Path"
    }

    try {
        return (Get-Content -LiteralPath $Path -Raw -ErrorAction Stop | ConvertFrom-Json -ErrorAction Stop)
    } catch {
        throw "Could not parse '$Path' as JSON: $($_.Exception.Message)"
    }
}

function Invoke-NativeCapture {
    param(
        [Parameter(Mandatory)][string]$FilePath,
        [string[]]$Arguments = @(),
        [string]$WorkingDirectory
    )

    $previousLocation = Get-Location
    $nativeOutput = @()
    $nativeExitCode = 999
    $previousErrorAction = $ErrorActionPreference

    try {
        # Native stderr is diagnostic output, not a PowerShell exception.
        $ErrorActionPreference = 'Continue'
        if ($WorkingDirectory) {
            Set-Location -LiteralPath $WorkingDirectory
        }

        $nativeOutput = @(& $FilePath @Arguments 2>&1)
        $nativeExitCode = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previousErrorAction
        Set-Location -LiteralPath $previousLocation.Path
    }

    return [pscustomobject]@{
        ExitCode = [int]$nativeExitCode
        Output   = @($nativeOutput)
    }
}

function Invoke-CheckedNative {
    param(
        [Parameter(Mandatory)][string]$FilePath,
        [string[]]$Arguments = @(),
        [Parameter(Mandatory)][string]$Description,
        [string]$WorkingDirectory
    )

    Write-Step $Description
    $result = Invoke-NativeCapture -FilePath $FilePath -Arguments $Arguments -WorkingDirectory $WorkingDirectory

    foreach ($line in $result.Output) {
        Write-Host ([string]$line)
    }

    if ($result.ExitCode -ne 0) {
        throw "$Description failed (exit $($result.ExitCode))."
    }

    return $result
}

function Confirm-Action {
    param([Parameter(Mandatory)][string]$Prompt)

    if ($Yes) { return $true }
    $response = Read-Host "   $Prompt (y/N)"
    return ([string]$response).Trim().ToLowerInvariant() -eq 'y'
}

function Get-SafeMessage {
    param([AllowNull()][string]$Text)
    if ([string]::IsNullOrWhiteSpace($Text)) { return "$Bump bump" }
    return ($Text -replace '[\r\n]+', ' ').Trim()
}

function Test-DependencyMapEqual {
    param(
        [AllowNull()][object]$ManifestMap,
        [AllowNull()][object]$LockMap,
        [Parameter(Mandatory)][string]$FieldName
    )

    $manifestProperties = if ($null -eq $ManifestMap) { @() } else { @($ManifestMap.PSObject.Properties | Sort-Object Name) }
    $lockProperties = if ($null -eq $LockMap) { @() } else { @($LockMap.PSObject.Properties | Sort-Object Name) }

    if ($manifestProperties.Count -ne $lockProperties.Count) {
        throw "package-lock.json is out of sync: '$FieldName' does not match package.json. inspect the manifest/lockfile history, reconcile the dependency map, review the resulting diff, and commit the correction before releasing."
    }

    for ($index = 0; $index -lt $manifestProperties.Count; $index++) {
        if ($manifestProperties[$index].Name -ne $lockProperties[$index].Name -or
            [string]$manifestProperties[$index].Value -ne [string]$lockProperties[$index].Value) {
            throw "package-lock.json is out of sync: '$FieldName' does not match package.json. inspect the manifest/lockfile history, reconcile the dependency map, review the resulting diff, and commit the correction before releasing."
        }
    }
}

function Assert-PackageLockSynchronized {
    param(
        [Parameter(Mandatory)][object]$Manifest,
        [Parameter(Mandatory)][string]$LockPath
    )

    if (-not (Test-Path -LiteralPath $LockPath -PathType Leaf)) {
        throw 'package-lock.json is missing. This pipeline requires a committed package-lock.json.'
    }

    $lock = Read-JsonFile -Path $LockPath
    if ([string]$lock.name -ne [string]$Manifest.name -or
        [string]$lock.version -ne [string]$Manifest.version) {
        throw "package-lock.json top-level name/version does not match package.json. package.json=$($Manifest.name)@$($Manifest.version); package-lock.json=$($lock.name)@$($lock.version). inspect Git history to determine whether 1.0.5 or 1.0.7 is intended, then reconcile package.json and the lockfile, review the resulting diff, and commit the correction before releasing."
    }

    $rootProperty = $lock.packages.PSObject.Properties | Where-Object { $_.Name -eq '' } | Select-Object -First 1
    if ($null -eq $rootProperty) {
        throw 'package-lock.json has no packages[""] root entry. Regenerate it with the npm version used by this project.'
    }

    $lockRoot = $rootProperty.Value
    if ([string]$lockRoot.name -ne [string]$Manifest.name -or
        [string]$lockRoot.version -ne [string]$Manifest.version) {
        throw 'package-lock.json packages[""] name/version does not match package.json. Regenerate and commit the lockfile before releasing.'
    }

    foreach ($field in @('dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies')) {
        Test-DependencyMapEqual `
            -ManifestMap (Get-OptionalProperty -Object $Manifest -Name $field) `
            -LockMap (Get-OptionalProperty -Object $lockRoot -Name $field) `
            -FieldName $field
    }
}

function Get-RegistryUrl {
    param([Parameter(Mandatory)][object]$Manifest)

    if (-not [string]::IsNullOrWhiteSpace($Registry)) {
        $candidate = $Registry.Trim()
    } else {
        $publishConfig = Get-OptionalProperty -Object $Manifest -Name 'publishConfig'
        $configured = Get-OptionalProperty -Object $publishConfig -Name 'registry'

        if ($configured) {
            $candidate = [string]$configured
        } else {
            $scope = ([string]$Manifest.name).Split('/')[0]
            $scopedConfig = Invoke-NativeCapture -FilePath $script:NpmCommand -Arguments @('config', 'get', "${scope}:registry")
            $scopedValue = (($scopedConfig.Output | ForEach-Object { [string]$_ }) -join '').Trim()

            if ($scopedConfig.ExitCode -eq 0 -and
                -not [string]::IsNullOrWhiteSpace($scopedValue) -and
                $scopedValue -notin @('undefined', 'null')) {
                $candidate = $scopedValue
            } else {
                $defaultConfig = Invoke-NativeCapture -FilePath $script:NpmCommand -Arguments @('config', 'get', 'registry')
                if ($defaultConfig.ExitCode -ne 0) {
                    throw 'Could not determine the npm registry.'
                }
                $candidate = (($defaultConfig.Output | ForEach-Object { [string]$_ }) -join '').Trim()
            }
        }
    }

    $parsed = $null
    if (-not [Uri]::TryCreate($candidate, [UriKind]::Absolute, [ref]$parsed) -or
        $parsed.Scheme -notin @('https', 'http')) {
        throw "Invalid npm registry URL: '$candidate'."
    }

    return $candidate.TrimEnd('/') + '/'
}

function Get-RegistryDisplay {
    param([Parameter(Mandatory)][string]$Url)
    try {
        $uri = [Uri]$Url
        return '{0}://{1}{2}' -f $uri.Scheme, $uri.Authority, $uri.AbsolutePath.TrimEnd('/')
    } catch {
        return '(configured registry)'
    }
}

function Test-RemoteBranchSync {
    param(
        [Parameter(Mandatory)][string]$BranchName,
        [switch]$ReadOnly
    )

    $trackingRef = "refs/remotes/origin/$BranchName"

    if (-not $ReadOnly) {
        Invoke-CheckedNative -FilePath 'git' -Arguments @('fetch', '--quiet', 'origin', $BranchName) -Description "Fetching origin/$BranchName..." | Out-Null
    } else {
        Write-Info '[DryRun] No fetch performed; only existing remote-tracking data can be checked.'
    }

    $tracking = Invoke-NativeCapture -FilePath 'git' -Arguments @('rev-parse', '--verify', $trackingRef)
    if ($tracking.ExitCode -ne 0) {
        if ($ReadOnly) {
            Write-Warn "No local tracking ref for origin/$BranchName; remote synchronization cannot be verified without fetching."
            return
        }
        throw "Remote branch origin/$BranchName was not found. Push or create the branch before releasing."
    }

    $comparison = Invoke-NativeCapture -FilePath 'git' -Arguments @('rev-list', '--left-right', '--count', "HEAD...origin/$BranchName")
    if ($comparison.ExitCode -ne 0) {
        throw "Could not compare HEAD with origin/$BranchName."
    }

    $parts = ((($comparison.Output | ForEach-Object { [string]$_ }) -join ' ').Trim() -split '\s+')
    if ($parts.Count -lt 2) {
        throw "Unexpected Git comparison result for origin/$BranchName."
    }

    $ahead = [int]$parts[0]
    $behind = [int]$parts[1]

    if ($behind -gt 0) {
        throw "Local branch is $behind commit(s) behind origin/$BranchName. Update and retest before releasing."
    }

    if ($ahead -gt 0) {
        Write-Info "Local branch is $ahead commit(s) ahead of origin/$BranchName."
    } else {
        Write-Success "Local branch is synchronized with origin/$BranchName."
    }
}

function Test-ReleaseTagAvailable {
    param([Parameter(Mandatory)][string]$TagName)

    $localTag = Invoke-NativeCapture -FilePath 'git' -Arguments @('show-ref', '--verify', '--quiet', "refs/tags/$TagName")
    if ($localTag.ExitCode -eq 0) {
        throw "Git tag '$TagName' already exists locally. Refusing to reuse it."
    }
    if ($localTag.ExitCode -ne 1) {
        throw "Could not inspect local Git tag '$TagName'."
    }

    $remoteTag = Invoke-NativeCapture -FilePath 'git' -Arguments @('ls-remote', '--exit-code', '--tags', 'origin', "refs/tags/$TagName")
    if ($remoteTag.ExitCode -eq 0) {
        throw "Git tag '$TagName' already exists on origin. Refusing to reuse it."
    }
    if ($remoteTag.ExitCode -ne 2) {
        throw "Could not verify whether Git tag '$TagName' exists on origin."
    }
}

function New-IsolatedWorktree {
    $tempRoot = [System.IO.Path]::GetTempPath()
    $path = Join-Path $tempRoot ('liquidglass-release-' + [guid]::NewGuid().ToString('N'))

    Invoke-CheckedNative -FilePath 'git' -Arguments @('worktree', 'add', '--detach', $path, 'HEAD') -Description 'Creating isolated release worktree...' | Out-Null
    $script:StagePath = $path
    $script:StageCreated = $true

    # A project .npmrc may contain an auth token. Lock down the temporary
    # worktree before copying it; on Windows, %TEMP% is normally user-ACL'd.
    if ($env:OS -ne 'Windows_NT') {
        Invoke-CheckedNative -FilePath 'chmod' -Arguments @('700', $path) -Description 'Securing temporary worktree permissions...' | Out-Null
    }

    # Keep project-specific npm registry configuration available in the
    # temporary worktree. It is removed when the worktree is cleaned up.
    $projectNpmrc = Join-Path $script:RepoRoot '.npmrc'
    if (Test-Path -LiteralPath $projectNpmrc -PathType Leaf) {
        $stageNpmrc = Join-Path $path '.npmrc'
        Copy-Item -LiteralPath $projectNpmrc -Destination $stageNpmrc -Force
        if ($env:OS -ne 'Windows_NT') {
            Invoke-CheckedNative -FilePath 'chmod' -Arguments @('600', $stageNpmrc) -Description 'Protecting temporary npm credentials...' | Out-Null
        }
    }

    $sourceNodeModules = Join-Path $script:RepoRoot 'node_modules'
    if (-not (Test-Path -LiteralPath $sourceNodeModules -PathType Container)) {
        throw "node_modules was not found. Run 'npm install' after correcting the lockfile, then retry."
    }

    $targetNodeModules = Join-Path $path 'node_modules'
    if ($env:OS -eq 'Windows_NT') {
        New-Item -ItemType Junction -Path $targetNodeModules -Target $sourceNodeModules -ErrorAction Stop | Out-Null
    } else {
        New-Item -ItemType SymbolicLink -Path $targetNodeModules -Target $sourceNodeModules -ErrorAction Stop | Out-Null
    }

    return $path
}

function Invoke-PackageChecks {
    param([Parameter(Mandatory)][string]$WorkingDirectory)

    Write-Header 'LiquidGlass Validation'

    if (-not $SkipTests) {
        Invoke-CheckedNative -FilePath $script:NpmCommand -Arguments @('run', 'lint') -Description 'Running TypeScript checks...' -WorkingDirectory $WorkingDirectory | Out-Null
        Invoke-CheckedNative -FilePath $script:NpmCommand -Arguments @('test') -Description 'Running Node.js test suite...' -WorkingDirectory $WorkingDirectory | Out-Null
    } else {
        Write-Warn 'Skipping lint and tests (-SkipTests). The library build and package checks remain mandatory.'
    }

    # This is the actual distributable-library build. Do not substitute the
    # package's generic "build" script (tsc + Vite demo build).
    Invoke-CheckedNative -FilePath $script:NpmCommand -Arguments @('run', 'build:lib') -Description 'Building the publishable ESM/CJS library and declarations...' -WorkingDirectory $WorkingDirectory | Out-Null

    foreach ($requiredFile in @('dist/index.js', 'dist/index.cjs', 'dist/index.d.ts')) {
        $fullPath = Join-Path $WorkingDirectory ($requiredFile -replace '/', [System.IO.Path]::DirectorySeparatorChar)
        if (-not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
            throw "The library build did not produce required artifact '$requiredFile'. Check tsup configuration and package exports."
        }
    }

    Write-Success 'Required ESM, CommonJS, and TypeScript declaration artifacts exist.'
}

function Get-PublishLifecycleHooks {
    param([Parameter(Mandatory)][object]$Manifest)

    $scripts = Get-OptionalProperty -Object $Manifest -Name 'scripts'
    $hookNames = @('prepublish', 'prepublishOnly', 'preprepare', 'postprepare', 'prepack', 'postpack', 'publish', 'postpublish')
    $found = @()

    foreach ($hook in $hookNames) {
        $value = Get-OptionalProperty -Object $scripts -Name $hook
        if (-not [string]::IsNullOrWhiteSpace([string]$value)) {
            $found += $hook
        }
    }

    return $found
}

function Assert-PackagePayload {
    param([Parameter(Mandatory)][string]$WorkingDirectory)

    Write-Header 'Package Payload Inspection'
    $packResult = Invoke-NativeCapture -FilePath $script:NpmCommand -Arguments @('pack', '--dry-run', '--json', '--ignore-scripts', '--registry', $script:RegistryUrl) -WorkingDirectory $WorkingDirectory

    foreach ($line in $packResult.Output) {
        Write-Host ([string]$line)
    }
    if ($packResult.ExitCode -ne 0) {
        throw "npm pack --dry-run failed (exit $($packResult.ExitCode))."
    }

    $jsonText = ($packResult.Output | ForEach-Object { [string]$_ }) -join [Environment]::NewLine
    try {
        $packData = ConvertFrom-Json -InputObject $jsonText -ErrorAction Stop
    } catch {
        throw "Could not parse npm pack --dry-run JSON output: $($_.Exception.Message)"
    }

    $packageRecord = @($packData)[0]
    $paths = @($packageRecord.files | ForEach-Object { ([string]$_.path).Replace('\', '/') })
    foreach ($requiredPath in @('dist/index.js', 'dist/index.cjs', 'dist/index.d.ts')) {
        if ($requiredPath -notin $paths) {
            throw "The npm package payload is missing '$requiredPath'. Refusing to publish."
        }
    }

    Write-Success "npm package payload contains all required artifacts ($($paths.Count) files listed)."
}

function Read-Otp {
    while ($true) {
        $secureValue = Read-Host -Prompt '   Enter the 6-digit npm OTP' -AsSecureString
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureValue)
        try {
            $value = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
        } finally {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        }

        if ($value -match '^\d{6}$') { return $value }
        Write-Warn 'OTP must be exactly six digits. Try again.'
    }
}

function Invoke-NpmPublish {
    param(
        [Parameter(Mandatory)][string[]]$Arguments,
        [AllowNull()][string]$OtpValue
    )

    $hadPreviousOtp = Test-Path -LiteralPath 'Env:npm_config_otp'
    $previousOtp = if ($hadPreviousOtp) { $env:npm_config_otp } else { $null }

    try {
        # npm accepts config through npm_config_* environment variables. This
        # avoids placing the one-time code in the child process command line.
        if ($DryRun) {
            Remove-Item -LiteralPath 'Env:npm_config_otp' -ErrorAction SilentlyContinue
        } elseif (-not [string]::IsNullOrWhiteSpace($OtpValue)) {
            $env:npm_config_otp = $OtpValue
        }

        $result = Invoke-NativeCapture -FilePath $script:NpmCommand -Arguments $Arguments -WorkingDirectory $script:StagePath
    } finally {
        if ($hadPreviousOtp) {
            $env:npm_config_otp = $previousOtp
        } else {
            Remove-Item -LiteralPath 'Env:npm_config_otp' -ErrorAction SilentlyContinue
        }
    }

    foreach ($line in $result.Output) {
        Write-Host ([string]$line)
    }

    $outputText = ($result.Output | ForEach-Object { [string]$_ }) -join [Environment]::NewLine
    return [pscustomobject]@{
        ExitCode  = $result.ExitCode
        Output    = $outputText
        OtpNeeded = ($outputText -match '(?i)EOTP|one-time password|two-factor|2FA|otp')
    }
}

function Assert-VersionNotPublished {
    param(
        [Parameter(Mandatory)][string]$PackageName,
        [Parameter(Mandatory)][string]$Version
    )

    $spec = "$PackageName@$Version"
    $result = Invoke-NativeCapture -FilePath $script:NpmCommand -Arguments @('view', $spec, 'version', '--json', '--registry', $script:RegistryUrl)

    if ($result.ExitCode -eq 0) {
        throw "$spec already exists on $(Get-RegistryDisplay -Url $script:RegistryUrl). Choose a new version; published versions cannot be overwritten."
    }

    $details = ($result.Output | ForEach-Object { [string]$_ }) -join ' '
    if ($details -notmatch '(?i)E404|404 Not Found|is not in this registry|No match found') {
        throw "Could not verify whether $spec already exists. npm view failed: $details"
    }
}

function Update-LocalReleaseMetadata {
    param([Parameter(Mandatory)][string]$WorkingDirectory)

    Write-Header 'Recording Published Version'

    foreach ($manifestFile in $script:OriginalManifestFiles) {
        $source = Join-Path $WorkingDirectory $manifestFile
        $destination = Join-Path $script:RepoRoot $manifestFile
        if (Test-Path -LiteralPath $source -PathType Leaf) {
            Copy-Item -LiteralPath $source -Destination $destination -Force
            $script:ManifestFilesToCommit += $manifestFile
        }
    }

    if ('package.json' -notin $script:ManifestFilesToCommit) {
        throw 'The release worktree did not contain package.json after publish.'
    }

    # Stage only package manifests. Never use git add -A in a release script.
    Invoke-CheckedNative -FilePath 'git' -Arguments (@('add', '--') + $script:ManifestFilesToCommit) -Description 'Staging only package version metadata...' | Out-Null

    $staged = Invoke-NativeCapture -FilePath 'git' -Arguments @('diff', '--cached', '--name-only')
    if ($staged.ExitCode -ne 0) { throw 'Could not inspect the staged release changes.' }

    $stagedFiles = @($staged.Output | ForEach-Object { ([string]$_).Trim() } | Where-Object { $_ })
    foreach ($path in $stagedFiles) {
        if ($path -notin $script:ManifestFilesToCommit) {
            throw "Unexpected staged path '$path'. Refusing to create a release commit."
        }
    }
    if ($stagedFiles.Count -eq 0) {
        throw 'No version metadata changes were staged after publish.'
    }

    $commitMessage = "release: v$($script:NewVersion) - $script:ReleaseMessage"
    Invoke-CheckedNative -FilePath 'git' -Arguments @('commit', '-m', $commitMessage) -Description 'Creating release commit...' | Out-Null
    Invoke-CheckedNative -FilePath 'git' -Arguments @('tag', '-a', $script:ReleaseTag, '-m', "Release $script:PackageName@$($script:NewVersion)") -Description "Creating annotated tag $($script:ReleaseTag)..." | Out-Null
}

function Cleanup-Worktree {
    if ($script:StageCreated -and $script:StagePath) {
        try {
            $cleanup = Invoke-NativeCapture -FilePath 'git' -Arguments @('worktree', 'remove', '--force', $script:StagePath) -WorkingDirectory $script:RepoRoot
            if ($cleanup.ExitCode -ne 0) {
                Write-Warn "Git could not remove the temporary worktree cleanly: $($cleanup.Output -join ' ')"
            }
        } catch {
            Write-Warn "Temporary worktree cleanup reported: $($_.Exception.Message)"
        }

        if (Test-Path -LiteralPath $script:StagePath) {
            try {
                Remove-Item -LiteralPath $script:StagePath -Recurse -Force -ErrorAction Stop
            } catch {
                Write-Warn "Temporary directory remains at '$($script:StagePath)': $($_.Exception.Message)"
            }
        }
    }
}

try {
    Write-Host "`n   LIQUIDGLASS · NPM RELEASE PIPELINE" -ForegroundColor Cyan
    Write-Host '   @kennejunior/liquidglass' -ForegroundColor Yellow

    Write-Header 'Pre-flight Checks'
    foreach ($commandName in @('git', 'node', 'npm')) {
        if (-not (Get-Command $commandName -ErrorAction SilentlyContinue)) {
            throw "'$commandName' is not installed or not available on PATH."
        }
    }

    $nodeVersionResult = Invoke-NativeCapture -FilePath 'node' -Arguments @('--version')
    if ($nodeVersionResult.ExitCode -ne 0) { throw 'Could not determine the installed Node.js version.' }
    $nodeVersionText = (($nodeVersionResult.Output | ForEach-Object { [string]$_ }) -join '').Trim().TrimStart('v')
    try { $nodeVersion = [version]$nodeVersionText } catch { throw "Unrecognized Node.js version '$nodeVersionText'." }
    if ($nodeVersion.Major -lt 22 -or ($nodeVersion.Major -eq 22 -and $nodeVersion.Minor -lt 6)) {
        throw "Node.js $nodeVersionText is too old for this package's test command. Use Node.js 22.6.0 or newer."
    }
    Write-Success "Node.js v$nodeVersionText detected."

    $rootResult = Invoke-NativeCapture -FilePath 'git' -Arguments @('rev-parse', '--show-toplevel')
    if ($rootResult.ExitCode -ne 0) { throw 'Current directory is not inside a Git repository.' }
    $script:RepoRoot = (($rootResult.Output | ForEach-Object { [string]$_ }) -join '').Trim()
    Set-Location -LiteralPath $script:RepoRoot

    $branchResult = Invoke-NativeCapture -FilePath 'git' -Arguments @('branch', '--show-current')
    $script:Branch = (($branchResult.Output | ForEach-Object { [string]$_ }) -join '').Trim()
    if ($branchResult.ExitCode -ne 0 -or [string]::IsNullOrWhiteSpace($script:Branch)) {
        throw 'Detached HEAD state or missing branch. Checkout a release branch first.'
    }

    $remoteResult = Invoke-NativeCapture -FilePath 'git' -Arguments @('remote', 'get-url', 'origin')
    if ($remoteResult.ExitCode -ne 0) { throw "No 'origin' remote is configured." }

    $status = Invoke-NativeCapture -FilePath 'git' -Arguments @('status', '--porcelain=v1', '--untracked-files=all')
    if ($status.ExitCode -ne 0) { throw 'Could not inspect the Git working tree.' }
    if (@($status.Output).Count -gt 0) {
        Write-Host ($status.Output -join [Environment]::NewLine) -ForegroundColor DarkGray
        throw 'Git working tree is not clean. Commit or stash all changes before releasing.'
    }
    Write-Success "Clean Git working tree on branch '$($script:Branch)'."

    if (-not (Test-Path -LiteralPath 'package.json' -PathType Leaf)) {
        throw 'package.json was not found at the repository root.'
    }

    $manifest = Read-JsonFile -Path 'package.json'
    if ([string]$manifest.name -ne $script:PackageName) {
        throw "Wrong package. Expected '$($script:PackageName)' but found '$($manifest.name)'."
    }
    if ($manifest.private -eq $true) {
        throw 'package.json marks this package as private; npm publication is blocked.'
    }
    if ([string]::IsNullOrWhiteSpace([string]$manifest.version)) {
        throw 'package.json is missing a version.'
    }

    Write-Success "Found $($manifest.name)@$($manifest.version)."

    Assert-PackageLockSynchronized -Manifest $manifest -LockPath 'package-lock.json'
    Write-Success 'package.json and package-lock.json are synchronized.'

    $scripts = Get-OptionalProperty -Object $manifest -Name 'scripts'
    foreach ($requiredScript in @('lint', 'test', 'build:lib')) {
        if ([string]::IsNullOrWhiteSpace([string](Get-OptionalProperty -Object $scripts -Name $requiredScript))) {
            throw "Required package script '$requiredScript' is missing from package.json."
        }
    }

    $prepareScript = [string](Get-OptionalProperty -Object $scripts -Name 'prepare')
    if (-not [string]::IsNullOrWhiteSpace($prepareScript) -and
        $prepareScript.Trim() -ne 'npm run build:lib') {
        throw "The package's prepare hook has changed ('$prepareScript'). Review it before using this pipeline, which builds the library explicitly and publishes with --ignore-scripts."
    }

    $lifecycleHooks = @(Get-PublishLifecycleHooks -Manifest $manifest)
    if ($lifecycleHooks.Count -gt 0) {
        throw "Additional npm publish lifecycle hooks were found ($($lifecycleHooks -join ', ')). Review and integrate them before using --ignore-scripts. The existing prepare hook is handled explicitly by 'npm run build:lib'."
    }

    $files = @($manifest.files)
    if ('dist' -notin $files) {
        throw "package.json must include 'dist' in its files array because the public entry points resolve from dist/."
    }

    $exports = Get-OptionalProperty -Object $manifest -Name 'exports'
    $rootExport = Get-OptionalProperty -Object $exports -Name '.'
    if ([string](Get-OptionalProperty -Object $rootExport -Name 'import') -ne './dist/index.js' -or
        [string](Get-OptionalProperty -Object $rootExport -Name 'require') -ne './dist/index.cjs' -or
        [string](Get-OptionalProperty -Object $rootExport -Name 'types') -ne './dist/index.d.ts' -or
        [string]$manifest.main -ne 'dist/index.cjs' -or
        [string]$manifest.module -ne 'dist/index.js' -or
        [string]$manifest.types -ne 'dist/index.d.ts') {
        throw 'package.json main/module/types/exports do not match the expected LiquidGlass dist entry points.'
    }

    $publishConfig = Get-OptionalProperty -Object $manifest -Name 'publishConfig'
    if ([string](Get-OptionalProperty -Object $publishConfig -Name 'access') -ne 'public') {
        throw "Scoped package must explicitly set publishConfig.access to 'public'."
    }

    $prereleaseBumps = @('prepatch', 'preminor', 'premajor', 'prerelease')
    if ($PreId -and $Bump -notin $prereleaseBumps) {
        throw "-PreId can only be used with a prerelease bump: $($prereleaseBumps -join ', ')."
    }

    $script:RegistryUrl = Get-RegistryUrl -Manifest $manifest
    Write-Info "Registry: $(Get-RegistryDisplay -Url $script:RegistryUrl)"

    if (-not $Tag) {
        $configuredTag = Get-OptionalProperty -Object $publishConfig -Name 'tag'
        if ($configuredTag) {
            $Tag = [string]$configuredTag
        } elseif ($Bump -in $prereleaseBumps) {
            $Tag = if ($PreId) { $PreId } else { 'next' }
        }
    }

    if ($Tag -and $Tag -match '^(?:v)?\d+\.\d+\.\d+(?:[-+].*)?$') {
        throw "'$Tag' looks like a semantic version and should not be used as an npm dist-tag."
    }

    Write-Header 'Git Synchronization'
    Test-RemoteBranchSync -BranchName $script:Branch -ReadOnly:$DryRun

    if ($Bump -in @('major', 'premajor') -and -not (Confirm-Action -Prompt "This is a $Bump release. Continue?")) {
        throw 'Release cancelled by user.'
    }

    if ([string]::IsNullOrWhiteSpace($Message) -and -not $Yes) {
        $Message = Read-Host '   Enter a short release message'
    }
    $script:ReleaseMessage = Get-SafeMessage -Text $Message

    if ($DryRun) {
        Write-Warn 'DRY RUN: the real working tree, Git refs, and npm registry will not be changed.'
    } else {
        $whoami = Invoke-NativeCapture -FilePath $script:NpmCommand -Arguments @('whoami', '--registry', $script:RegistryUrl)
        if ($whoami.ExitCode -ne 0 -or @($whoami.Output).Count -eq 0) {
            throw "Not authenticated to $(Get-RegistryDisplay -Url $script:RegistryUrl). Run 'npm login --registry <registry>' first."
        }
        $npmUser = (($whoami.Output | ForEach-Object { [string]$_ }) -join '').Trim()
        Write-Success "Authenticated to npm as '$npmUser'."
    }

    $tagPrefixResult = Invoke-NativeCapture -FilePath $script:NpmCommand -Arguments @('config', 'get', 'tag-version-prefix')
    $tagPrefix = if ($tagPrefixResult.ExitCode -eq 0) { (($tagPrefixResult.Output | ForEach-Object { [string]$_ }) -join '').Trim() } else { 'v' }
    if ($tagPrefix -eq 'undefined' -or $tagPrefix -eq 'null') { $tagPrefix = 'v' }

    Write-Header 'Isolated Release Build'
    $stage = New-IsolatedWorktree
    Invoke-PackageChecks -WorkingDirectory $stage

    # Bump only the isolated copy. The real working tree remains untouched
    # until npm has confirmed publication.
    $versionArguments = @('version', $Bump, '--no-git-tag-version', '--ignore-scripts')
    if ($PreId) { $versionArguments += @('--preid', $PreId) }
    Invoke-CheckedNative -FilePath $script:NpmCommand -Arguments $versionArguments -Description "Calculating and preparing the $Bump version in the temporary worktree..." -WorkingDirectory $stage | Out-Null

    $stagedManifest = Read-JsonFile -Path (Join-Path $stage 'package.json')
    $script:NewVersion = [string]$stagedManifest.version
    if ([string]::IsNullOrWhiteSpace($script:NewVersion) -or $script:NewVersion -eq [string]$manifest.version) {
        throw "npm did not produce a new version. Current=$($manifest.version); calculated=$($script:NewVersion)."
    }

    $script:ReleaseTag = "$tagPrefix$($script:NewVersion)"
    Write-Success "Release version: $($manifest.version) → $($script:NewVersion)"

    Test-ReleaseTagAvailable -TagName $script:ReleaseTag
    Assert-VersionNotPublished -PackageName $script:PackageName -Version $script:NewVersion
    Assert-PackagePayload -WorkingDirectory $stage

    Write-Header 'Publishing'
    $publishArguments = @('publish', '--ignore-scripts', '--registry', $script:RegistryUrl)
    if ($Tag) { $publishArguments += @('--tag', $Tag) }
    if ($DryRun) { $publishArguments += '--dry-run' }

    if (-not $DryRun -and -not (Confirm-Action -Prompt "Publish $($script:PackageName)@$($script:NewVersion) to $(Get-RegistryDisplay -Url $script:RegistryUrl)?")) {
        throw 'Publication cancelled by user.'
    }

    if (-not $DryRun -and $Otp -and $Otp -notmatch '^\d{6}$') {
        throw '-Otp must contain exactly six digits.'
    }

    $otpPrompted = $false
    while ($true) {
        $publishResult = Invoke-NpmPublish -Arguments $publishArguments -OtpValue $Otp
        if ($publishResult.ExitCode -eq 0) {
            $script:Published = -not $DryRun
            if ($DryRun) {
                Write-Success 'npm publish --dry-run completed successfully.'
            } else {
                Write-Success "Published $($script:PackageName)@$($script:NewVersion)."
            }
            break
        }

        if (-not $DryRun -and -not $Otp -and -not $otpPrompted -and $publishResult.OtpNeeded) {
            $otpPrompted = $true
            if ($Yes) {
                throw "npm requested an OTP, but -Yes is non-interactive. Retry with -Otp <6-digit-code>. No release commit or tag has been created."
            }
            Write-Warn 'npm requires a one-time password.'
            $Otp = Read-Otp
            continue
        }

        throw "npm publish failed (exit $($publishResult.ExitCode)). The real Git repository has not yet received a release commit or tag. Review npm output and check the registry before retrying."
    }

    if ($DryRun) {
        Write-Header 'Dry Run Complete'
        Write-Success "Preview successful for $($script:PackageName)@$($script:NewVersion). No release was published and the real repository was not modified."
    } else {
        Update-LocalReleaseMetadata -WorkingDirectory $stage

        if ($NoPush) {
            Write-Warn 'Git push skipped (-NoPush). The published release commit and tag exist locally.'
            Write-Info "Push with: git push origin $($script:Branch) --follow-tags"
        } else {
            Write-Header 'Pushing Release'
            $push = Invoke-NativeCapture -FilePath 'git' -Arguments @('push', 'origin', $script:Branch, '--follow-tags') -WorkingDirectory $script:RepoRoot
            foreach ($line in $push.Output) { Write-Host ([string]$line) }
            if ($push.ExitCode -ne 0) {
                throw "npm published successfully, but Git push failed. Retry with: git push origin $($script:Branch) --follow-tags"
            }
            Write-Success 'Release commit and tag pushed to origin.'
        }
    }

    $elapsed = Format-Duration -Span $script:Stopwatch.Elapsed
    Write-Header 'Release Summary'
    Write-Info "Package:  $($script:PackageName)"
    Write-Info "Version:  $($manifest.version) → $($script:NewVersion)"
    Write-Info "Tag:      $($script:ReleaseTag)"
    Write-Info "Branch:   $($script:Branch)"
    Write-Info "Registry: $(Get-RegistryDisplay -Url $script:RegistryUrl)"
    Write-Info "Duration: $elapsed"

    if ($DryRun) {
        Write-Success 'Dry run finished. No npm publication or real-repository release changes were made.'
    } else {
        Write-Success 'LiquidGlass release completed. 🎉'
    }

    exit 0
} catch {
    Write-Fail $_.Exception.Message

    if ($script:Published -and $script:NewVersion) {
        Write-Warn "npm has accepted $($script:PackageName)@$($script:NewVersion), but a later Git step failed. Do not publish this version again."
        if ($script:ReleaseTag) {
            Write-Info "Inspect package.json/package-lock.json, then complete the Git release and tag '$($script:ReleaseTag)' manually."
            Write-Info "After the local commit/tag are correct, push with: git push origin $($script:Branch) --follow-tags"
        }
    } elseif ($script:NewVersion) {
        Write-Info 'No release commit or tag was created in the real repository.'
    }

    exit 1
} finally {
    Cleanup-Worktree
    [Console]::ResetColor()
}
