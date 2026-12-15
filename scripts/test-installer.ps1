#requires -Version 7.0
# Use a clean Windows test account. The Start menu and uninstall entry are real.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath "$root/package.json" -Raw | ConvertFrom-Json).version
$dir = Join-Path $root "release/Flintstroke-$version-win-x64"
$setup = "$dir-setup.exe"
$expected = (Get-Content -LiteralPath "$setup.sha256" -Raw).Split(' ')[0]
if ((Get-FileHash -LiteralPath $setup).Hash -ne $expected) { throw 'Installer hash mismatch.' }
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\vividStareium.Flintstroke_is1'
$start = Join-Path ([Environment]::GetFolderPath('Programs')) 'Flintstroke.lnk'
$desktop = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'Flintstroke.lnk'
foreach ($item in @($key, $start, $desktop, "$env:LOCALAPPDATA\Programs\Flintstroke")) {
    if (Test-Path -LiteralPath $item) { throw 'Refusing to disturb an existing Flintstroke installation.' }
}

$id = [guid]::NewGuid().ToString('N')
$target = Join-Path $root ".test-cache/Setup 测试 ⚙ $id"
$exe = Join-Path $target 'Flintstroke.exe'
$uninstall = Join-Path $target 'unins000.exe'
$marker = Join-Path $target 'unrelated.txt'
$previous = $env:TYPETEST_EXE
function Invoke-SetupTest([string] $Path, [string] $Options) {
    $params = "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART $Options"
    $proc = Start-Process -WindowStyle Hidden -FilePath $Path -ArgumentList $params -Wait -PassThru
    if ($proc.ExitCode) { throw "Setup process exited with $($proc.ExitCode)" }
}
try {
    foreach ($language in @('zhCN', 'en')) {
        Invoke-SetupTest $setup ('/LANG=' + $language + ' /DIR="' + $target + '"')
        $entry = Get-ItemProperty -LiteralPath $key
        if ($entry.DisplayVersion -ne $version -or $entry.UninstallString.Trim('"') -ne $uninstall) {
            throw 'Unexpected Windows uninstall entry.'
        }
        if (!(Test-Path -LiteralPath $start) -or (Test-Path -LiteralPath $desktop)) {
            throw 'Unexpected shortcuts.'
        }
        # WScript.Shell converts shortcut targets to the system ANSI code page.
        # Read the Unicode path via the Windows Shell, including on English runners.
        $shell = New-Object -ComObject Shell.Application
        $programs = $shell.NameSpace((Split-Path $start -Parent))
        $destination = $programs.ParseName((Split-Path $start -Leaf)).GetLink.Path
        if ($destination -ne $exe) { throw "Expected shortcut to '$exe', got '$destination'." }
        if ($language -eq 'zhCN') { Set-Content -LiteralPath $marker -Value $id }
        Write-Output "Installed $version ($language). Uninstall entry and Start menu verified."
    }
    $files = Get-ChildItem -LiteralPath $dir -Recurse -File -Force
    foreach ($file in $files) {
        $copy = Join-Path $target ([IO.Path]::GetRelativePath($dir, $file.FullName))
        if ((Get-FileHash -LiteralPath $file.FullName).Hash -ne (Get-FileHash -LiteralPath $copy).Hash) {
            throw "Installed file differs from portable version: $($file.Name)"
        }
    }
    Write-Output "Verified $($files.Count) installed files against the portable package."
    $signature = Get-AuthenticodeSignature -LiteralPath $setup
    foreach ($bin in @($exe, $uninstall)) {
        $actual = Get-AuthenticodeSignature -LiteralPath $bin
        if ($actual.Status -ne $signature.Status -or
            $actual.SignerCertificate.Thumbprint -ne $signature.SignerCertificate.Thumbprint) {
            throw "Inconsistent signature on $bin"
        }
    }
    $env:TYPETEST_EXE = $exe
    & "$root/node_modules/.bin/playwright.cmd" test e2e/boot.spec.ts e2e/ghost-comments.spec.ts "--output=test-results/setup-$id"
    if ($LASTEXITCODE) { throw 'Installed desktop tests failed.' }
} finally {
    $env:TYPETEST_EXE = $previous
    if (Test-Path -LiteralPath $uninstall -PathType Leaf) { Invoke-SetupTest $uninstall '/LANG=ru' }
}
foreach ($item in @($key, $start, $exe, $uninstall)) {
    if (Test-Path -LiteralPath $item) { throw "Left behind after uninstall: $item" }
}
if ((Get-Content -LiteralPath $marker) -ne $id) { throw 'Unrelated file was changed.' }
Remove-Item -LiteralPath $marker
[IO.Directory]::Delete($target, $false)
Write-Output 'Uninstall removed the app, shortcut and registration and preserved unrelated files.'
