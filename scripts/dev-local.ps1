# Local development without spending the Firestore quota: starts the Firestore emulator and runs
# `next dev` inside it on port 3061. The server code (Admin SDK) then reads and writes the emulator,
# because `firebase emulators:exec` sets FIRESTORE_EMULATOR_HOST. Auth stays on the real project, so
# signing in still works; pages that read Firestore from the browser (login, profile) still reach
# production.
#
#   powershell -File scripts/dev-local.ps1
#
# Data: loaded from .emulador/ if it exists (see scripts/copiar-a-emulador.mjs to fill it).
# Changes made while it runs are kept only with `npm run emulador:guardar` before stopping.
param(
  [string]$JavaHome = $env:JAVA_HOME,
  [string]$SocketDir = 'C:\Users\Public\jdk-sockets',
  [int]$Port = 3061
)
$ErrorActionPreference = 'Stop'

# Java needs a socket folder with an ASCII-only path: user folders with accents ("martínd")
# make the emulator fail with "Unable to establish loopback connection".
if (-not $JavaHome) {
  $JavaHome = (Get-ChildItem "$env:USERPROFILE\tools" -Directory -Filter 'jdk-21*' | Select-Object -First 1).FullName
}
if (-not $JavaHome -or -not (Test-Path "$JavaHome\bin\java.exe")) {
  throw 'Java 21 not found: pass -JavaHome or set JAVA_HOME.'
}
if (-not (Test-Path $SocketDir)) { New-Item -ItemType Directory -Path $SocketDir | Out-Null }

$env:JAVA_HOME = $JavaHome
$env:JAVA_TOOL_OPTIONS = "-Djdk.net.unixdomain.tmpdir=$SocketDir"
$env:PATH = "$JavaHome\bin;$env:PATH"

Set-Location (Split-Path $PSScriptRoot -Parent)
$importar = @()
if (Test-Path '.emulador\firebase-export-metadata.json') { $importar = @('--import', '.emulador') }
else { Write-Host 'No saved emulator data yet: starting empty. Fill it with scripts/copiar-a-emulador.mjs.' }

# Same project id as the app (NEXT_PUBLIC_FIREBASE_PROJECT_ID), so the emulator serves its data.
npx.cmd firebase emulators:exec --only firestore --project vertical-hub-eu @importar "npm.cmd run dev -- -p $Port"
exit $LASTEXITCODE
