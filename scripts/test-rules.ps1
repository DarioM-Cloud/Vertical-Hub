# Runs the Firestore rules tests on Windows: `powershell -File scripts/test-rules.ps1`
# Java needs a socket folder with an ASCII-only path: user folders with accents ("martínd")
# make the emulator fail with "Unable to establish loopback connection".
param(
  [string]$JavaHome = $env:JAVA_HOME,
  [string]$SocketDir = 'C:\Users\Public\jdk-sockets'
)
$ErrorActionPreference = 'Stop'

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

npm.cmd run test:rules
exit $LASTEXITCODE
