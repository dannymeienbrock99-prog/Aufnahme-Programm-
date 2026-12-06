$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$plugin = Join-Path $root 'streamdeck\com.crazybatto.capture.sdPlugin'
$release = Join-Path $root 'release'
$resolvedPlugin = (Resolve-Path $plugin).Path
if (-not $resolvedPlugin.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw 'Plugin source must stay inside the project.'
}
New-Item -ItemType Directory -Force -Path $release | Out-Null
$zipPath = Join-Path $release 'Crazy_Batto_Capture_Studio.streamDeckPlugin.zip'
$packagePath = Join-Path $release 'Crazy_Batto_Capture_Studio.streamDeckPlugin'
if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath }
if (Test-Path -LiteralPath $packagePath) { Remove-Item -LiteralPath $packagePath }
Compress-Archive -Path $plugin -DestinationPath $zipPath -CompressionLevel Optimal
Move-Item -LiteralPath $zipPath -Destination $packagePath
Write-Output "Plugin package written to $packagePath"
