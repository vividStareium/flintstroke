#requires -Version 7.0
# Run from PowerShell after npm run package. This never publishes a release.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$pkg = Get-Content -LiteralPath (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
$arch = (node -p 'process.arch').Trim()
$folder = "$($pkg.brandEnglish)-$($pkg.version)-win-$arch"
$dir = Join-Path $root "release/$folder"
$zip = "$dir.zip"
$checksum = "$zip.sha256"
if (-not (Test-Path -LiteralPath (Join-Path $dir "$($pkg.brandEnglish).exe") -PathType Leaf)) {
    throw "Build the Windows package first ($folder)"
}
if ((Test-Path -LiteralPath $zip) -or (Test-Path -LiteralPath $checksum)) {
    throw 'Refusing to overwrite a previously packaged version.'
}

# Include a single top-level folder. Verify every file before writing the outer checksum.
$expected = @{}
foreach ($file in (Get-ChildItem -LiteralPath $dir -Recurse -File -Force)) {
    $relative = [IO.Path]::GetRelativePath($dir, $file.FullName).Replace('\','/')
    $expected.Add("$folder/$relative", (Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash)
}
[IO.Compression.ZipFile]::CreateFromDirectory($dir, $zip, [IO.Compression.CompressionLevel]::Optimal, $true)
$contents = [IO.Compression.ZipFile]::OpenRead($zip)
try {
    $count = $expected.Count
    foreach ($entry in $contents.Entries) {
        if (!$entry.Name) { continue }
        $stream = $entry.Open()
        try {
            $hash = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($stream))
        } finally { $stream.Dispose() }
        if ($expected[$entry.FullName] -ne $hash) { throw "Archive mismatch at $($entry.FullName)" }
        $expected.Remove($entry.FullName)
    }
    if ($expected.Count) { throw "Missing $($expected.Count) files in ZIP" }
} finally { $contents.Dispose() }
$digest = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
Set-Content -LiteralPath $checksum -Encoding ascii -Value "$digest *$folder.zip"
Write-Output "$count files verified in $folder.zip ($((Get-Item -LiteralPath $zip).Length) bytes)"
Write-Output "$digest *$folder.zip"
