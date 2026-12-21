# Signs every installer in -ArtifactRoot with the release author's RSA key and writes <installer>.sig next to it.
# The app verifies these detached signatures (Core/ReleaseSignature.cs) for unsigned builds too, so a release
# without signatures is refused by the updater. The private key is never stored in the repository.
param(
    [Parameter(Mandatory = $true)][string]$ArtifactRoot,
    [string]$KeyPath = $(if ($env:UNIVER_RELEASE_KEY) { $env:UNIVER_RELEASE_KEY } else { Join-Path $HOME '.univer-release\release-key.xml' })
)
$ErrorActionPreference = 'Stop'
$root = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($ArtifactRoot)
$key = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($KeyPath)
if (!(Test-Path -LiteralPath $root -PathType Container)) { throw "Artifact folder not found: $root" }
if (!(Test-Path -LiteralPath $key -PathType Leaf)) { throw "Release signing key not found: $key. Create one with scripts/new-release-key.ps1 and keep it offline." }
$setups = @(Get-ChildItem -LiteralPath $root -File -Filter '*-setup.exe' | Sort-Object Name)
if ($setups.Count -eq 0) { throw "No *-setup.exe installers found in $root" }
$rsa = New-Object System.Security.Cryptography.RSACryptoServiceProvider
try {
    $rsa.PersistKeyInCsp = $false
    $rsa.FromXmlString((Get-Content -LiteralPath $key -Raw -Encoding UTF8))
    if ($rsa.PublicOnly) { throw "The key at $key has no private part." }
    $public = New-Object System.Security.Cryptography.RSACryptoServiceProvider
    try { $public.FromXmlString($rsa.ToXmlString($false)) } finally { }
    $hashAlgorithm = [System.Security.Cryptography.SHA256]::Create()
    try {
        $oid = [System.Security.Cryptography.CryptoConfig]::MapNameToOID('SHA256')
        foreach ($setup in $setups) {
            $stream = [IO.File]::OpenRead($setup.FullName)
            try { $digest = $hashAlgorithm.ComputeHash($stream) } finally { $stream.Dispose() }
            $signature = $rsa.SignHash($digest, $oid)
            if (!$public.VerifyHash($digest, $oid, $signature)) { throw "Signature self-check failed for $($setup.Name)" }
            [IO.File]::WriteAllBytes("$($setup.FullName).sig", $signature)
            Write-Output "Signed $($setup.Name): $((Get-FileHash -LiteralPath $setup.FullName -Algorithm SHA256).Hash) -> $($setup.Name).sig ($($signature.Length) bytes)"
        }
    }
    finally { $hashAlgorithm.Dispose(); $public.Dispose() }
}
finally { $rsa.Dispose() }
