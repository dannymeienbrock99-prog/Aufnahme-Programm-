#ifndef ReleaseDir
#error ReleaseDir fehlt
#endif
#ifndef AppVersion
#error AppVersion fehlt
#endif
#define Product "Crazy_Batto Capture Studio"
[Setup]
AppId=de.crazybatto.capturestudio.desktop
AppName={#Product}
AppVersion={#AppVersion}
AppPublisher=Crazy_Batto
VersionInfoCompany=Crazy_Batto
VersionInfoDescription={#Product} Setup
VersionInfoProductName={#Product}
VersionInfoVersion={#AppVersion}.0
DefaultDirName={localappdata}\Programs\CrazyBatto\Capture Studio
DefaultGroupName={#Product}
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableDirPage=no
DisableProgramGroupPage=yes
OutputDir={#ReleaseDir}
OutputBaseFilename=Crazy_Batto_Capture_Studio_{#AppVersion}_Setup
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern
SetupIconFile=..\..\assets\brand.ico
WizardSmallImageFile={#ReleaseDir}\TeamAlpha.bmp
LicenseFile=..\..\LICENSES\EULA.txt
UninstallDisplayIcon={app}\{#Product}.exe
SetupLogging=yes
[Languages]
Name: "german"; MessagesFile: "compiler:Languages\German.isl"
[Tasks]
Name: "desktopicon"; Description: "Desktop-Verknüpfung erstellen"; GroupDescription: "Verknüpfungen:"
[Files]
Source: "{#ReleaseDir}\payload\{#Product}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
[Icons]
Name: "{autoprograms}\{#Product}"; Filename: "{app}\{#Product}.exe"; IconFilename: "{app}\assets\brand.ico"
Name: "{autodesktop}\{#Product}"; Filename: "{app}\{#Product}.exe"; IconFilename: "{app}\assets\brand.ico"; Tasks: desktopicon
[Run]
Filename: "{app}\{#Product}.exe"; Description: "{#Product} starten"; Flags: nowait postinstall skipifsilent

