$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$release = Join-Path $root 'release'
$staging = Join-Path $release 'package'
$payload = Join-Path $release 'payload\Crazy_Batto Capture Studio'
$setup = Join-Path $release 'Crazy_Batto Capture Studio_Setup.exe'
$apk = Join-Path $release 'Crazy_Batto_Capture.apk'
$plugin = Join-Path $release 'Crazy_Batto_Capture_Studio.streamDeckPlugin'
$archive = Join-Path $release 'Crazy_Batto_Capture_Studio_Complete.zip'
foreach ($required in @($setup,$apk,$plugin,(Join-Path $payload 'runtime\CaptureStudioRuntime.exe'),(Join-Path $payload 'LICENSES\EULA.txt'))) {
  if (-not (Test-Path -LiteralPath $required -PathType Leaf)) { throw "Release component missing: $required" }
}
New-Item -ItemType Directory -Force -Path $release | Out-Null
$resolvedRelease = (Resolve-Path $release).Path
if (Test-Path -LiteralPath $staging) {
  $resolvedStaging = (Resolve-Path $staging).Path
  if (-not $resolvedStaging.StartsWith($resolvedRelease, [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Refusing to replace a folder outside release.' }
  Remove-Item -LiteralPath $resolvedStaging -Recurse -Force
}
New-Item -ItemType Directory -Force -Path (Join-Path $staging 'PC\payload') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $staging 'Handy') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $staging 'Stream-Deck') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $staging 'Quellcode') | Out-Null
Copy-Item -LiteralPath $setup -Destination (Join-Path $staging 'PC')
Copy-Item -LiteralPath $payload -Destination (Join-Path $staging 'PC\payload') -Recurse
Copy-Item -LiteralPath $apk -Destination (Join-Path $staging 'Handy')
Copy-Item -LiteralPath $plugin -Destination (Join-Path $staging 'Stream-Deck')
Copy-Item -LiteralPath (Join-Path $root 'docs\README-Installieren.txt') -Destination (Join-Path $staging 'README.txt')

$source = Join-Path $staging 'Quellcode'
foreach ($name in @('assets','docs','src','streamdeck','LICENSES')) { Copy-Item -LiteralPath (Join-Path $root $name) -Destination $source -Recurse }
foreach ($name in @('package.json','README.md')) { Copy-Item -LiteralPath (Join-Path $root $name) -Destination $source }
Copy-Item -LiteralPath (Join-Path $root 'mobile') -Destination $source -Recurse
$androidBuild = Join-Path $source 'mobile\android-native\build'
if (Test-Path -LiteralPath $androidBuild) { Remove-Item -LiteralPath $androidBuild -Recurse -Force }
Copy-Item -LiteralPath (Join-Path $root 'scripts') -Destination $source -Recurse

if (Test-Path -LiteralPath $archive) {
  $resolvedArchive = (Resolve-Path $archive).Path
  if (-not $resolvedArchive.StartsWith($resolvedRelease, [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Refusing to replace a ZIP outside release.' }
  Remove-Item -LiteralPath $resolvedArchive -Force
}
Compress-Archive -Path (Join-Path $staging '*') -DestinationPath $archive -CompressionLevel Optimal
$item = Get-Item -LiteralPath $archive
Write-Output "Complete package: $($item.FullName) ($($item.Length) bytes)"
