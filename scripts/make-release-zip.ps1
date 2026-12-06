$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$version = (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
$release = Join-Path $root 'release\desktop'
$setup = Get-Item -LiteralPath (Join-Path $release ('Crazy_Batto_Capture_Studio_' + $version + '_Setup.exe'))
$target = Join-Path $release ('Crazy_Batto_Capture_Studio_PC_' + $version + '.zip')
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$stream = [IO.File]::Open($target + '.tmp','Create','ReadWrite','None')
try {
    $archive = [IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Create,$true)
    try {
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$setup.FullName,$setup.Name,[IO.Compression.CompressionLevel]::NoCompression) | Out-Null
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,(Join-Path $root 'docs\README-Installieren.txt'),'Start.txt') | Out-Null
    } finally { $archive.Dispose() }
} finally { $stream.Dispose() }
if (Test-Path -LiteralPath $target) { Copy-Item -LiteralPath ($target + '.tmp') -Destination $target -Force; Remove-Item -LiteralPath ($target + '.tmp') }
else { [IO.File]::Move($target + '.tmp',$target) }
Get-Item -LiteralPath $target | Select-Object Name,Length

