$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$release = Join-Path $root 'release'
$staging = Join-Path $release 'pc-package'
$product = 'Crazy_Batto Capture Studio'
$payload = Join-Path $release ('payload\' + $product)
$setup = Join-Path $release ($product + '_Setup.exe')
$appEntry = Join-Path $payload 'runtime\resources\app\src\main\main.cjs'
$runtimeExe = Join-Path $payload 'runtime\CaptureStudioRuntime.exe'
$launcher = Join-Path $payload ($product + '.exe')
$archive = Join-Path $release 'Crazy_Batto_Capture_Studio_PC.zip'

foreach ($required in @($setup, $runtimeExe, $appEntry, $launcher, (Join-Path $payload 'LICENSES\EULA.txt'))) {
  if (-not (Test-Path -LiteralPath $required -PathType Leaf)) { throw "PC-Release-Datei fehlt: $required" }
}

New-Item -ItemType Directory -Force -Path $release | Out-Null
$resolvedRelease = (Resolve-Path -LiteralPath $release).Path
if (Test-Path -LiteralPath $staging) {
  $resolvedStaging = (Resolve-Path -LiteralPath $staging).Path
  if (-not $resolvedStaging.StartsWith($resolvedRelease + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Der ZIP-Arbeitsordner liegt außerhalb von release.' }
  Remove-Item -LiteralPath $resolvedStaging -Recurse -Force
}
New-Item -ItemType Directory -Force -Path (Join-Path $staging 'PC\payload') | Out-Null
Copy-Item -LiteralPath $setup -Destination (Join-Path $staging 'PC')
Copy-Item -LiteralPath $payload -Destination (Join-Path $staging 'PC\payload') -Recurse
Copy-Item -LiteralPath (Join-Path $root 'docs\README-Installieren.txt') -Destination (Join-Path $staging 'README.txt')

if (Test-Path -LiteralPath $archive) {
  $resolvedArchive = (Resolve-Path -LiteralPath $archive).Path
  if (-not $resolvedArchive.StartsWith($resolvedRelease + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Die vorhandene ZIP liegt außerhalb von release.' }
  Remove-Item -LiteralPath $resolvedArchive -Force
}
Compress-Archive -Path (Join-Path $staging '*') -DestinationPath $archive -CompressionLevel Optimal
$item = Get-Item -LiteralPath $archive
Write-Output "Windows-PC-Paket: $($item.FullName) ($($item.Length) Bytes)"
