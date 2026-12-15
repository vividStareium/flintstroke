#requires -Version 7.0
# Build from the same clean directory as portable.ps1. Sign before creating a ZIP.
[CmdletBinding()]
param(
    [string] $CompilerPath = 'ISCC.exe',
    [ValidatePattern('^[0-9a-fA-F]{40}$')]
    [string] $CertificateThumbprint,
    [string] $SignToolPath = 'signtool.exe'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath "$root/package.json" -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Expected a numeric release version.' }
$dir = Join-Path $root "release/Flintstroke-$version-win-x64"
$app = Join-Path $dir 'Flintstroke.exe'
$setup = "$dir-setup.exe"
$meta = Get-Content -LiteralPath "$dir/resources/app/package.json" -Raw | ConvertFrom-Json
if ($meta.version -ne $version -or (Get-Item -LiteralPath $app).VersionInfo.ProductVersion -ne $version) {
    throw 'Build a clean x64 package for this version first.'
}
if ((Test-Path -LiteralPath $setup) -or (Test-Path -LiteralPath "$setup.sha256")) {
    throw 'Refusing to overwrite an existing installer or checksum.'
}
$compiler = (Get-Command $CompilerPath -CommandType Application -ErrorAction Stop).Source
$options = @('--no-ide-signtools', "--define=ProductVersion=$version")
function Assert-ReleaseSignature([string] $File) {
    $result = Get-AuthenticodeSignature -LiteralPath $File
    if ($result.Status -ne 'Valid' -or $result.SignerCertificate.Thumbprint -ne $CertificateThumbprint -or
        !$result.TimeStamperCertificate) {
        throw "Expected a valid, timestamped signature from the requested certificate on $File"
    }
}
if ($PSBoundParameters.ContainsKey('CertificateThumbprint')) {
    $cert = Get-ChildItem -Path Cert:\CurrentUser\My -CodeSigningCert |
        Where-Object Thumbprint -eq $CertificateThumbprint
    if (!$cert -or !$cert.HasPrivateKey -or !$cert.Verify()) {
        throw 'A trusted code signing certificate with a private key is required in CurrentUser\My.'
    }
    $tool = (Get-Command $SignToolPath -CommandType Application -ErrorAction Stop).Source
    $sign = @('sign', '/sha1', $CertificateThumbprint, '/fd', 'SHA256',
              '/tr', 'http://timestamp.digicert.com', '/td', 'SHA256')
    if ((Get-AuthenticodeSignature -LiteralPath $app).Status -eq 'NotSigned') {
        if ((Test-Path -LiteralPath "$dir.zip") -or (Test-Path -LiteralPath "$dir.zip.sha256")) {
            throw 'Sign the application before packaging the ZIP.'
        }
        & $tool @sign $app
        if ($LASTEXITCODE) { throw "Application signing failed ($LASTEXITCODE)" }
    }
    Assert-ReleaseSignature $app
    $command = '$q' + $tool + '$q ' + ($sign -join ' ') + ' $f'
    $options += @('--define=SignRelease', "--signtool=flintstroke=$command")
} else {
    Write-Warning 'Building an unsigned installer.'
}
& $compiler @options (Join-Path $PSScriptRoot 'windows.iss')
if ($LASTEXITCODE) { throw "Installer compilation failed ($LASTEXITCODE)" }
if ($CertificateThumbprint) { Assert-ReleaseSignature $setup }
$digest = (Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash
$line = "$digest *$(Split-Path $setup -Leaf)"
Set-Content -LiteralPath "$setup.sha256" -Encoding ascii -Value $line
Write-Output $line
