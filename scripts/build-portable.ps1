param(
  [string]$RuntimeRoot = (Join-Path $env:LOCALAPPDATA 'Programs\CrazyBatto\BattoSuite')
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$release = Join-Path $root 'release'
$payloadRoot = Join-Path $release 'payload'
$appName = 'Crazy_Batto Capture Studio'
$appFolder = Join-Path $payloadRoot $appName
$runtime = Join-Path $appFolder 'runtime'
$runtimeExe = Join-Path $RuntimeRoot 'Batto 3-in-1.exe'
$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'

if (-not (Test-Path -LiteralPath $runtimeExe -PathType Leaf) -and (Test-Path -LiteralPath 'C:\Users\Batto\AppData\Local\Programs\CrazyBatto\BattoSuite\Batto 3-in-1.exe' -PathType Leaf)) {
  $RuntimeRoot = 'C:\Users\Batto\AppData\Local\Programs\CrazyBatto\BattoSuite'
  $runtimeExe = Join-Path $RuntimeRoot 'Batto 3-in-1.exe'
}
if (-not (Test-Path -LiteralPath $runtimeExe -PathType Leaf)) { throw "Die Electron-Laufzeit fehlt: $runtimeExe" }
if (-not (Test-Path -LiteralPath (Join-Path $RuntimeRoot 'resources\app.asar') -PathType Leaf)) { throw "Die gefundene Laufzeit ist unvollständig: $RuntimeRoot" }
if (-not (Test-Path -LiteralPath $csc -PathType Leaf)) { throw 'Der Microsoft-.NET-C#-Compiler fehlt auf diesem Windows-Rechner.' }

New-Item -ItemType Directory -Force -Path $release | Out-Null
$resolvedRelease = (Resolve-Path -LiteralPath $release).Path
if (Test-Path -LiteralPath $appFolder) {
  $resolvedOld = (Resolve-Path -LiteralPath $appFolder).Path
  if (-not $resolvedOld.StartsWith($resolvedRelease + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Der alte Build-Ordner liegt außerhalb von release.' }
  Remove-Item -LiteralPath $resolvedOld -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $runtime | Out-Null

$runtimeFiles = @(
  'chrome_100_percent.pak', 'chrome_200_percent.pak', 'd3dcompiler_47.dll', 'dxcompiler.dll', 'dxil.dll',
  'ffmpeg.dll', 'icudtl.dat', 'libEGL.dll', 'libGLESv2.dll', 'resources.pak', 'snapshot_blob.bin',
  'v8_context_snapshot.bin', 'vk_swiftshader_icd.json', 'vk_swiftshader.dll', 'vulkan-1.dll',
  'LICENSE.electron.txt', 'LICENSES.chromium.html'
)
foreach ($name in $runtimeFiles) {
  $source = Join-Path $RuntimeRoot $name
  if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw "Electron-Komponente fehlt: $source" }
  Copy-Item -LiteralPath $source -Destination $runtime
}
Copy-Item -LiteralPath $runtimeExe -Destination (Join-Path $runtime 'CaptureStudioRuntime.exe')
Copy-Item -LiteralPath (Join-Path $RuntimeRoot 'locales') -Destination $runtime -Recurse

$appRoot = Join-Path $runtime 'resources\app'
$mainTarget = Join-Path $appRoot 'src\main'
$rendererTarget = Join-Path $appRoot 'src\renderer'
$assetsTarget = Join-Path $appRoot 'assets'
$licensesTarget = Join-Path $appRoot 'LICENSES'
New-Item -ItemType Directory -Force -Path $mainTarget, $rendererTarget, $assetsTarget, $licensesTarget | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $appFolder 'assets'), (Join-Path $appFolder 'LICENSES') | Out-Null
Copy-Item -Path (Join-Path $root 'src\main\*') -Destination $mainTarget -Force
Copy-Item -Path (Join-Path $root 'src\renderer\*') -Destination $rendererTarget -Force
Copy-Item -Path (Join-Path $root 'assets\*') -Destination $assetsTarget -Recurse -Force
Copy-Item -LiteralPath (Join-Path $root 'LICENSES\EULA.txt') -Destination $licensesTarget
Copy-Item -LiteralPath (Join-Path $root 'package.json') -Destination $appRoot
Copy-Item -Path (Join-Path $root 'assets\*') -Destination (Join-Path $appFolder 'assets') -Recurse -Force
Copy-Item -Path (Join-Path $root 'LICENSES\*') -Destination (Join-Path $appFolder 'LICENSES') -Force

$entryPoint = Join-Path $appRoot 'src\main\main.cjs'
$preload = Join-Path $appRoot 'src\main\preload.cjs'
$html = Join-Path $appRoot 'src\renderer\index.html'
if (-not (Test-Path -LiteralPath $entryPoint -PathType Leaf) -or -not (Test-Path -LiteralPath $preload -PathType Leaf) -or -not (Test-Path -LiteralPath $html -PathType Leaf)) {
  throw 'Der PC-Aufnahmecode wurde nicht vollständig in den Runtime-Ordner kopiert.'
}

$icon = Join-Path $root 'assets\brand.ico'
$launcher = Join-Path $appFolder ($appName + '.exe')
& $csc /nologo /target:winexe /optimize+ /codepage:65001 "/out:$launcher" "/win32icon:$icon" /reference:System.dll /reference:System.Windows.Forms.dll (Join-Path $root 'scripts\Launcher.cs')
if ($LASTEXITCODE -ne 0) { throw 'Der Programmstarter konnte nicht erstellt werden.' }

$setup = Join-Path $release ($appName + '_Setup.exe')
& $csc /nologo /target:winexe /optimize+ /codepage:65001 "/out:$setup" "/win32icon:$icon" /reference:System.dll /reference:System.Core.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:Microsoft.CSharp.dll (Join-Path $root 'scripts\installer\Program.cs')
if ($LASTEXITCODE -ne 0) { throw 'Der Windows-Installer konnte nicht erstellt werden.' }

Write-Output "Windows-PC-Payload: $appFolder"
Write-Output "Installer: $setup"
