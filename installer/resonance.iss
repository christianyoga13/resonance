; Inno Setup script untuk installer Windows Resonance
; Dipanggil dari GitHub Actions:
;   iscc /DAppVersion=0.1.0 /DSourceDir=dist /DOutputName=Resonance-Setup-v0.1.0 installer\resonance.iss

#ifndef AppVersion
  #define AppVersion "0.1.0"
#endif

#ifndef SourceDir
  #define SourceDir "..\dist"
#endif

#ifndef OutputName
  #define OutputName "Resonance-Setup-v0.1.0"
#endif

[Setup]
AppId={{8F5E39E2-7C31-4E53-9A41-64F1B3F7D201}
AppName=Resonance
AppVersion={#AppVersion}
AppPublisher=Resonance
AppPublisherURL=https://github.com/christianyoga13/resonance
DefaultDirName={localappdata}\Programs\Resonance
DefaultGroupName=Resonance
PrivilegesRequired=lowest
AllowNoIcons=yes
OutputDir=..\release-out
OutputBaseFilename={#OutputName}
SetupIconFile=..\ui\resonance.ico
UninstallDisplayIcon={app}\resonance.exe
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#SourceDir}\resonance.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\yt-dlp.exe"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\Resonance"; Filename: "{app}\resonance.exe"
Name: "{group}\Uninstall Resonance"; Filename: "{uninstallexe}"
Name: "{autodesktop}\Resonance"; Filename: "{app}\resonance.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\resonance.exe"; Description: "Launch Resonance"; Flags: nowait postinstall skipifsilent
