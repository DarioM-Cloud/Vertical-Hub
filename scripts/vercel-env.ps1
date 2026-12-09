# Copies the production environment variables from .env.local to the linked Vercel project.
# Run it yourself from the project root: it handles secrets and prints only variable names.
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/vercel-env.ps1
# Re-running is safe: --force overwrites the existing values.
#   -KeyPath <file>  service account JSON, when GOOGLE_APPLICATION_CREDENTIALS does not name it
#   -OnlyKey         send only FIREBASE_SERVICE_ACCOUNT_BASE64
param(
    [string]$KeyPath,
    [switch]$OnlyKey
)

$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

if (-not (Get-Command vercel -ErrorAction SilentlyContinue)) { throw 'Vercel CLI not found in PATH.' }
if (-not (Test-Path '.vercel/project.json')) { throw 'Project not linked: run "vercel link" first.' }
if (-not (Test-Path '.env.local')) { throw '.env.local not found.' }

# Parse KEY=VALUE lines, ignoring comments and surrounding quotes.
$vars = @{}
# UTF-8 explicitly: PowerShell 5.1 reads ANSI by default and breaks paths with accented user folders.
foreach ($line in Get-Content '.env.local' -Encoding UTF8) {
    if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$') {
        $vars[$Matches[1]] = $Matches[2].Trim().Trim('"').Trim("'")
    }
}

function Add-VercelVar([string]$Name, [string]$Value, [switch]$Secret) {
    $kind = if ($Secret) { '--sensitive' } else { '--no-sensitive' }
    $ErrorActionPreference = 'Continue'
    $global:LASTEXITCODE = -1
    & vercel env add $Name --environment production --value $Value $kind --force --yes *> $null
    if ($LASTEXITCODE -eq 0) { Write-Host "SENT  $Name" } else { Write-Host "FAIL  $Name (exit $LASTEXITCODE)"; $script:failed = $true }
    $script:expected += $Name
}

$script:expected = @()

$script:failed = $false
$public = 'API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'STORAGE_BUCKET', 'MESSAGING_SENDER_ID', 'APP_ID' |
    ForEach-Object { "NEXT_PUBLIC_FIREBASE_$_" }
if (-not $OnlyKey) {
    foreach ($name in $public) {
        if ($vars[$name]) { Add-VercelVar $name $vars[$name] } else { Write-Host "MISS  $name (not in .env.local)"; $script:failed = $true }
    }
}

# Service account: the JSON file, sent as base64. Source: -KeyPath, then .env.local, then the environment.
$source = if ($KeyPath) { '-KeyPath' } elseif ($vars['GOOGLE_APPLICATION_CREDENTIALS']) { '.env.local' } elseif ($env:GOOGLE_APPLICATION_CREDENTIALS) { 'environment' } else { $null }
$path = switch ($source) {
    '-KeyPath'    { $KeyPath }
    '.env.local'  { $vars['GOOGLE_APPLICATION_CREDENTIALS'] }
    'environment' { $env:GOOGLE_APPLICATION_CREDENTIALS }
}
if ($path) { $path = [Environment]::ExpandEnvironmentVariables($path.Replace('~', $env:USERPROFILE)) }

if (-not $source) {
    Write-Host 'MISS  FIREBASE_SERVICE_ACCOUNT_BASE64 (no key path: pass -KeyPath <file.json>)'
    $script:failed = $true
} elseif (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
    Write-Host "MISS  FIREBASE_SERVICE_ACCOUNT_BASE64 (the path from $source is not a file: pass -KeyPath <file.json>)"
    $script:failed = $true
} else {
    $json = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $path), [Text.Encoding]::UTF8)
    if ($json -notmatch '"type"\s*:\s*"service_account"') {
        Write-Host 'MISS  FIREBASE_SERVICE_ACCOUNT_BASE64 (the file is not a service account JSON)'
        $script:failed = $true
    } else {
        $b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json))
        Add-VercelVar 'FIREBASE_SERVICE_ACCOUNT_BASE64' $b64 -Secret
    }
}

# Only needed by the hourly occupancy feed (/api/aforo); the demo works without it.
if (-not $OnlyKey) {
    if ($vars['AFORO_INGEST_SECRET']) { Add-VercelVar 'AFORO_INGEST_SECRET' $vars['AFORO_INGEST_SECRET'] -Secret }
    else { Write-Host 'SKIP  AFORO_INGEST_SECRET (not in .env.local; /api/aforo will answer 503 until it is set)' }
}

# Read back from Vercel: an exit code of 0 is not proof that the variable is there.
$ErrorActionPreference = 'Continue'
$listing = (& vercel env ls production 2>&1 | Out-String)
foreach ($name in $script:expected) {
    if ($listing -match "(?m)^\s*$name\s") { Write-Host "OK    $name (present in Vercel)" }
    else { Write-Host "FAIL  $name (not in Vercel after sending)"; $script:failed = $true }
}

if ($script:failed) { Write-Host 'Some variables are missing.'; exit 1 }
Write-Host 'Done: every variable is in Vercel.'
