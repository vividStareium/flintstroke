; Compile via installer.ps1 after building a clean Windows package.
#define PackageName "Flintstroke-" + ProductVersion + "-win-x64"

[Setup]
AppId=vividStareium.Flintstroke
AppName=Flintstroke
AppVersion={#ProductVersion}
AppPublisher=vividStareium
AppPublisherURL=https://github.com/vividStareium/flintstroke
AppSupportURL=https://github.com/vividStareium/flintstroke/issues
AppUpdatesURL=https://github.com/vividStareium/flintstroke/releases
VersionInfoVersion={#ProductVersion}.0
VersionInfoDescription=Flintstroke Setup
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=lowest
DefaultDirName={localappdata}\Programs\Flintstroke
DisableProgramGroupPage=yes
DisableWelcomePage=yes
UninstallDisplayIcon={app}\Flintstroke.exe
SetupIconFile=..\brand\icon.ico
WizardStyle=modern dynamic
OutputDir=..\release
OutputBaseFilename={#PackageName}-setup
Compression=lzma2/normal
SolidCompression=yes
RestartApplications=no
#ifdef SignRelease
SignTool=flintstroke
SignedUninstaller=yes
#endif

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "zhCN"; MessagesFile: "compiler:Languages\ChineseSimplified.isl"
Name: "ru"; MessagesFile: "compiler:Languages\Russian.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
Source: "..\release\{#PackageName}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\Flintstroke"; Filename: "{app}\Flintstroke.exe"
Name: "{userdesktop}\Flintstroke"; Filename: "{app}\Flintstroke.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Flintstroke.exe"; Description: "{cm:LaunchProgram,Flintstroke}"; Flags: nowait postinstall skipifsilent
