# Creates a new RSA-2048 release signing key outside the repository (default %USERPROFILE%\.univer-release\).
# Prints the public XML to paste into src/Univer.Desktop/Core/ReleaseSignature.cs. Back up the private key offline:
# losing it means existing builds cannot verify future releases, and anyone who gets it can sign a malicious update.
param(
    [string]$KeyPath = $(if ($env:UNIVER_RELEASE_KEY) { $env:UNIVER_RELEASE_KEY } else { Join-Path $HOME '.univer-release\release-key.xml' }),
    [switch]$Force
)
$ErrorActionPreference = 'Stop'
$path = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($KeyPath)
if ((Test-Path -LiteralPath $path) -and !$Force) { throw "Key already exists: $path. Pass -Force to replace it." }
$directory = Split-Path -Parent $path
New-Item -ItemType Directory -Force -Path $directory | Out-Null
$rsa = New-Object System.Security.Cryptography.RSACryptoServiceProvider 2048
try {
    $rsa.PersistKeyInCsp = $false
    [IO.File]::WriteAllText($path, $rsa.ToXmlString($true), (New-Object Text.UTF8Encoding($false)))
    Write-Output "Private key written: $path"
    Write-Output 'Restrict access to it and keep an offline backup. Public key for Core/ReleaseSignature.cs:'
    Write-Output $rsa.ToXmlString($false)
}
finally { $rsa.Dispose() }
