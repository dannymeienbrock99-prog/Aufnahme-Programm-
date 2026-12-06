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
$runtimeSource = Join-Path $RuntimeRoot 'resources\app.asar'
$node = (Get-Command node -ErrorAction Stop).Source
$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $csc)) { throw 'Microsoft .NET Framework C# compiler is unavailable.' }
if (-not (Test-Path -LiteralPath $runtimeSource) -and (Test-Path -LiteralPath 'C:\Users\Batto\AppData\Local\Programs\CrazyBatto\BattoSuite\resources\app.asar')) {
  $RuntimeRoot = 'C:\Users\Batto\AppData\Local\Programs\CrazyBatto\BattoSuite'
  $runtimeSource = Join-Path $RuntimeRoot 'resources\app.asar'
}
if (-not (Test-Path -LiteralPath $runtimeSource)) { throw "Electron runtime source not found: $RuntimeRoot" }

New-Item -ItemType Directory -Force -Path $release | Out-Null
$resolvedRelease = (Resolve-Path $release).Path
if (Test-Path -LiteralPath $appFolder) {
  $resolvedOld = (Resolve-Path $appFolder).Path
  if (-not $resolvedOld.StartsWith($resolvedRelease, [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Refusing to replace a folder outside release.' }
  Remove-Item -LiteralPath $resolvedOld -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $runtime | Out-Null

$runtimeFiles = @(
  'chrome_100_percent.pak','chrome_200_percent.pak','d3dcompiler_47.dll','dxcompiler.dll','dxil.dll',
  'ffmpeg.dll','icudtl.dat','libEGL.dll','libGLESv2.dll','resources.pak','snapshot_blob.bin',
  'v8_context_snapshot.bin','vk_swiftshader_icd.json','vk_swiftshader.dll','vulkan-1.dll',
  'LICENSE.electron.txt','LICENSES.chromium.html'
)
foreach ($name in $runtimeFiles) {
  $source = Join-Path $RuntimeRoot $name
  if (-not (Test-Path -LiteralPath $source)) { throw "Electron runtime component missing: $name" }
  Copy-Item -LiteralPath $source -Destination $runtime
}
Copy-Item -LiteralPath (Join-Path $RuntimeRoot 'Batto 3-in-1.exe') -Destination (Join-Path $runtime 'CaptureStudioRuntime.exe')
Copy-Item -LiteralPath (Join-Path $RuntimeRoot 'locales') -Destination $runtime -Recurse
New-Item -ItemType Directory -Force -Path (Join-Path $runtime 'resources\app') | Out-Null
Copy-Item -LiteralPath (Join-Path $root 'src') -Destination (Join-Path $runtime 'resources\app') -Recurse
$mainEntry = Join-Path $runtime 'resources\app\src\main\main.cjs'
if (-not (Test-Path -LiteralPath $mainEntry -PathType Leaf)) { throw "Packaged Electron entrypoint missing: $mainEntry" }
Copy-Item -LiteralPath (Join-Path $root 'assets') -Destination (Join-Path $runtime 'resources\app') -Recurse
Copy-Item -LiteralPath (Join-Path $root 'LICENSES') -Destination (Join-Path $runtime 'resources\app') -Recurse
Copy-Item -LiteralPath (Join-Path $root 'package.json') -Destination (Join-Path $runtime 'resources\app\package.json')
Copy-Item -LiteralPath (Join-Path $root 'assets') -Destination $appFolder -Recurse
Copy-Item -LiteralPath (Join-Path $root 'LICENSES') -Destination $appFolder -Recurse
New-Item -ItemType Directory -Force -Path (Join-Path $runtime 'resources\app\node_modules') | Out-Null
& $node (Join-Path $root 'scripts\extract-asar-packages.cjs') $runtimeSource (Join-Path $runtime 'resources\app\node_modules')
if ($LASTEXITCODE -ne 0) { throw 'Could not extract OBS WebSocket runtime dependencies.' }

$icon = Join-Path $root 'assets\brand.ico'
$launcher = Join-Path $appFolder ($appName + '.exe')
& $csc /nologo /target:winexe /optimize+ /codepage:65001 "/out:$launcher" "/win32icon:$icon" /reference:System.dll /reference:System.Windows.Forms.dll (Join-Path $root 'scripts\Launcher.cs')
if ($LASTEXITCODE -ne 0) { throw 'Launcher compilation failed.' }

$setup = Join-Path $release ($appName + '_Setup.exe')
& $csc /nologo /target:winexe /optimize+ /codepage:65001 "/out:$setup" "/win32icon:$icon" /reference:System.dll /reference:System.Core.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:Microsoft.CSharp.dll (Join-Path $root 'scripts\installer\Program.cs')
if ($LASTEXITCODE -ne 0) { throw 'Installer compilation failed.' }
Write-Output "Windows app payload: $appFolder"
Write-Output "Installer: $setup"
