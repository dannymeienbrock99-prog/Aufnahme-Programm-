param([string]$RuntimeRoot, [string]$InnoCompiler)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (!$RuntimeRoot) {
    $RuntimeRoot = Join-Path $root 'node_modules\electron\dist'
    if (!(Test-Path -LiteralPath (Join-Path $RuntimeRoot 'electron.exe'))) {
        $installElectron = Join-Path $root 'node_modules\.bin\install-electron.cmd'
        if (Test-Path -LiteralPath $installElectron) {
            & $installElectron
            if ($LASTEXITCODE -ne 0) { throw 'Electron-Download fehlgeschlagen.' }
        }
    }
}
$runtimeExe = Join-Path $RuntimeRoot 'electron.exe'
if (!(Test-Path -LiteralPath $runtimeExe -PathType Leaf)) { throw 'Electron fehlt. Unter Windows npm install ausführen oder -RuntimeRoot mit einem entpackten Electron-x64-Ordner übergeben.' }
if (!$InnoCompiler) {
    $inno = Get-Command ISCC.exe -ErrorAction SilentlyContinue
    if ($inno) { $InnoCompiler = $inno.Source }
    else {
        $dirs = @((Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Programs'), [Environment]::GetFolderPath('ProgramFilesX86'), [Environment]::GetFolderPath('ProgramFiles'))
        $InnoCompiler = $dirs | ForEach-Object { Get-Item -Path (Join-Path $_ 'Inno Setup*\ISCC.exe') -ErrorAction SilentlyContinue } | Select-Object -First 1 -ExpandProperty FullName
    }
}
if (!$InnoCompiler -or !(Test-Path -LiteralPath $InnoCompiler -PathType Leaf)) { throw 'Inno Setup 6 (ISCC.exe) fehlt.' }
$csc = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$release = Join-Path $root 'release\desktop'
$product = 'Crazy_Batto Capture Studio'
$payload = Join-Path $release ('payload\' + $product)
$runtime = Join-Path $payload 'runtime'
$version = (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
New-Item $release -ItemType Directory -Force | Out-Null
if (Test-Path -LiteralPath $payload) {
    $old = (Resolve-Path -LiteralPath $payload).Path
    $expected = [IO.Path]::GetFullPath((Join-Path $release ('payload\' + $product)))
    if ($old -ne $expected -or !$old.StartsWith($root + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Ungültiges Build-Verzeichnis.' }
    Remove-Item -LiteralPath $old -Recurse -Force
}
New-Item $runtime -ItemType Directory -Force | Out-Null
foreach ($file in Get-ChildItem -LiteralPath $RuntimeRoot -File) {
    if ($file.Name -eq 'electron.exe') { Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $runtime 'CaptureStudioRuntime.exe') }
    else { Copy-Item -LiteralPath $file.FullName -Destination $runtime }
}
Copy-Item -LiteralPath (Join-Path $RuntimeRoot 'locales') -Destination $runtime -Recurse
$appRoot = Join-Path $runtime 'resources\app'
$appFiles = @('src/main/main.cjs','src/main/preload.cjs','src/main/studio-protocol.cjs',
              'src/renderer/index.html','src/renderer/styles.css','src/renderer/model.js','src/renderer/mixer.js','src/renderer/record.js','src/renderer/app.js',
              'assets/brand.ico','assets/brand-logo.png','LICENSES/EULA.txt','package.json')
foreach ($rel in $appFiles) {
    $dst = Join-Path $appRoot $rel
    New-Item (Split-Path $dst) -ItemType Directory -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $root $rel) -Destination $dst
}
New-Item (Join-Path $payload 'assets') -ItemType Directory -Force | Out-Null
$icon = Join-Path $root 'assets\brand.ico'
Copy-Item -LiteralPath $icon -Destination (Join-Path $payload 'assets')
$launcher = Join-Path $payload ($product + '.exe')
& $csc /nologo /target:winexe /optimize+ /codepage:65001 "/out:$launcher" "/win32icon:$icon" /reference:System.dll /reference:System.Windows.Forms.dll (Join-Path $root 'scripts\Launcher.cs')
if ($LASTEXITCODE -ne 0) { throw 'Programmstarter konnte nicht gebaut werden.' }
Add-Type -AssemblyName System.Drawing
$img = [Drawing.Image]::FromFile((Join-Path $root 'assets\brand-logo.png'))
$small = New-Object Drawing.Bitmap 64,64
$graphics = [Drawing.Graphics]::FromImage($small)
try {
    $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $graphics.DrawImage($img,0,0,64,64)
    $small.Save((Join-Path $release 'TeamAlpha.bmp'),[Drawing.Imaging.ImageFormat]::Bmp)
} finally { $graphics.Dispose(); $small.Dispose(); $img.Dispose() }
& $InnoCompiler /Qp "/DReleaseDir=$release" "/DAppVersion=$version" (Join-Path $PSScriptRoot 'installer\Studio.iss')
if ($LASTEXITCODE -ne 0) { throw 'Windows-Setup konnte nicht gebaut werden.' }
Write-Output (Join-Path $release ('Crazy_Batto_Capture_Studio_' + $version + '_Setup.exe'))

