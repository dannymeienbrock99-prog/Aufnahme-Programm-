param([string]$SdkRoot = 'C:\Users\Batto\AppData\Local\Android\Sdk')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$project = Join-Path $root 'mobile\android-native'
$build = Join-Path $project 'build'
if (-not (Test-Path -LiteralPath $SdkRoot)) { throw "Android SDK not found: $SdkRoot" }
$platform = Join-Path $SdkRoot 'platforms\android-36\android.jar'
$tools = Join-Path $SdkRoot 'build-tools\37.0.0'
$aapt = Join-Path $tools 'aapt.exe'
$d8 = Join-Path $tools 'd8.bat'
$zipalign = Join-Path $tools 'zipalign.exe'
$apksigner = Join-Path $tools 'apksigner.bat'
foreach ($file in @($platform,$aapt,$d8,$zipalign,$apksigner)) { if (-not (Test-Path -LiteralPath $file)) { throw "Android build component missing: $file" } }
$javaBin = if ($env:JAVA_HOME) { Join-Path $env:JAVA_HOME 'bin' } else { '' }
$javac = if ($javaBin -and (Test-Path (Join-Path $javaBin 'javac.exe'))) { Join-Path $javaBin 'javac.exe' } else { (Get-Command javac -ErrorAction Stop).Source }
$jar = if ($javaBin -and (Test-Path (Join-Path $javaBin 'jar.exe'))) { Join-Path $javaBin 'jar.exe' } else { (Get-Command jar -ErrorAction Stop).Source }
if (Test-Path -LiteralPath $build) {
  $resolvedBuild = (Resolve-Path $build).Path
  if (-not $resolvedBuild.StartsWith($project, [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Refusing to replace a build folder outside the Android project.' }
  Remove-Item -LiteralPath $resolvedBuild -Recurse -Force
}
$classes = Join-Path $build 'classes'
$dex = Join-Path $build 'dex'
New-Item -ItemType Directory -Force -Path $classes,$dex | Out-Null
$base = Join-Path $build 'base.apk'
Push-Location $project
try {
  & $aapt package -f -M (Join-Path $project 'AndroidManifest.xml') -S (Join-Path $project 'res') -I $platform -F $base
  if ($LASTEXITCODE -ne 0) { throw 'aapt resource packaging failed.' }
  & $javac -source 8 -target 8 -classpath $platform -d $classes (Join-Path $project 'src\de\crazybatto\capturemobile\MainActivity.java')
  if ($LASTEXITCODE -ne 0) { throw 'Android Java compilation failed.' }
  & $d8 --min-api 23 --output $dex (Get-ChildItem -LiteralPath $classes -Filter '*.class' -Recurse | ForEach-Object FullName)
  if ($LASTEXITCODE -ne 0) { throw 'Android dex generation failed.' }
  & $jar uf $base -C $dex classes.dex
  if ($LASTEXITCODE -ne 0) { throw 'Could not add classes.dex to the APK.' }
} finally { Pop-Location }
$aligned = Join-Path $build 'aligned.apk'
& $zipalign -f -p 4 $base $aligned
if ($LASTEXITCODE -ne 0) { throw 'APK alignment failed.' }
$keyStore = Join-Path $env:USERPROFILE '.android\debug.keystore'
if (-not (Test-Path -LiteralPath $keyStore)) { throw "Debug signing key missing: $keyStore" }
$apk = Join-Path $build 'Crazy_Batto_Capture.apk'
& $apksigner sign --ks $keyStore --ks-pass pass:android --key-pass pass:android --ks-key-alias androiddebugkey --out $apk $aligned
if ($LASTEXITCODE -ne 0) { throw 'APK signing failed.' }
& $apksigner verify --verbose $apk
if ($LASTEXITCODE -ne 0) { throw 'APK signature validation failed.' }
Write-Output "Built APK: $apk"
