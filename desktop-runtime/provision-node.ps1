<#
=============================================================================
 provision-node.ps1 -- fetch and VERIFY the pinned Node runtime (Windows).

 Stage 3 (3T2PGT4) lets the product "bundle OR securely provision a pinned
 runtime". This is the secure-provision half, and it is written in PowerShell
 on purpose: it is the one interpreter guaranteed present on every Windows box,
 so it can run BEFORE any Node exists. Everything after this point runs on the
 runtime this script installs -- which is why the pre-Stage-3 app's reliance on
 a node.exe already being on PATH was a real clean-machine failure and not a
 cosmetic one.

 SECURITY: the archive is accepted ONLY if its SHA256 equals the digest passed
 in from NODE-PIN.json (read from nodejs.org/dist/<v>/SHASUMS256.txt when the
 pin was written). A mismatch deletes the download and exits non-zero -- it
 fails CLOSED, so a corrupted or substituted archive can never be extracted.
 TLS 1.2+ is forced because the default on older PowerShell hosts may be SSL3.

 ENCODING RULE -- DO NOT BREAK THIS (measured on a real Windows 11 host,
 2026-12-09): this file is ASCII-only and is shipped with a UTF-8 BOM.
 Windows PowerShell 5.1 decodes a .ps1 with NO BOM as the system ANSI code
 page, so a single multi-byte UTF-8 character anywhere in the file -- even
 inside a comment -- corrupts the decode and the script dies with
 "The string is missing the terminator", which is NOT a quoting bug and sends
 you hunting in the wrong place. An em dash in a comment on line 53 was enough
 to make provisioning fail on the clean-room run. Keep it ASCII, keep the BOM.
=============================================================================
#>
param(
  [Parameter(Mandatory=$true)][string]$Url,
  [Parameter(Mandatory=$true)][string]$Sha256,
  [Parameter(Mandatory=$true)][string]$Dest,
  [Parameter(Mandatory=$true)][string]$ExeRel
)

$ErrorActionPreference = 'Stop'
# Tls13 is absent on older hosts; add what exists rather than throwing.
try {
  [Net.ServicePointManager]::SecurityProtocol =
    [Net.SecurityProtocolType]::Tls12 -bor [Net.SecurityProtocolType]::Tls13
} catch {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
}

function Say($m) { Write-Host "[provision-node] $m" }

$exe = Join-Path $Dest $ExeRel
if (Test-Path $exe) { Say "already provisioned: $exe"; exit 0 }

New-Item -ItemType Directory -Force -Path $Dest | Out-Null
$archive = Join-Path $Dest ([IO.Path]::GetFileName($Url))

Say "downloading $Url"
try {
  # Invoke-WebRequest's progress stream makes large downloads crawl; silence it.
  $prev = $ProgressPreference; $ProgressPreference = 'SilentlyContinue'
  Invoke-WebRequest -Uri $Url -OutFile $archive -UseBasicParsing -TimeoutSec 600
  $ProgressPreference = $prev
} catch {
  Say "DOWNLOAD FAILED: $($_.Exception.Message)"
  if (Test-Path $archive) { Remove-Item $archive -Force }
  exit 1
}

Say "verifying sha256"
$actual = (Get-FileHash -Path $archive -Algorithm SHA256).Hash.ToLower()
$expected = $Sha256.ToLower()
if ($actual -ne $expected) {
  Say "SHA256 MISMATCH - refusing to extract."
  Say "  expected: $expected"
  Say "  actual:   $actual"
  Remove-Item $archive -Force
  exit 1
}
Say "sha256 OK ($actual)"

Say "extracting to $Dest"
try {
  Expand-Archive -Path $archive -DestinationPath $Dest -Force
} catch {
  Say "EXTRACT FAILED: $($_.Exception.Message)"
  exit 1
}
Remove-Item $archive -Force

if (-not (Test-Path $exe)) { Say "extracted but $exe is missing"; exit 1 }

# Prove the runtime actually runs before declaring success.
$ver = & $exe --version 2>&1
if ($LASTEXITCODE -ne 0) { Say "provisioned node does not execute: $ver"; exit 1 }
Say "provisioned node $ver at $exe"
exit 0
