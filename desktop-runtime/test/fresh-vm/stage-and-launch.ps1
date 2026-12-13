<#
=============================================================================
 stage-and-launch.ps1 -- one command that stages the fresh-VM share and starts
 the pristine guest with THIS config actually applied.

 Run it on the WINDOWS host (not in WSL), from anywhere:
   powershell -NoProfile -ExecutionPolicy Bypass -File stage-and-launch.ps1 `
     -Installer C:\path\to\Vintinuum_0.3.0_x64-setup.exe `
     -RuntimeDir C:\path\to\repo\desktop-runtime

 MEASURED ON THIS MACHINE 2026-12-12 (task 3T2PGT4) -- the two facts that cost
 an hour and are the reason this script exists:

  1. `.wsb` HAS NO FILE ASSOCIATION here (`assoc .wsb` -> "File association
     not found for extension .wsb"), even though `ftype Windows.Sandbox` is
     registered. So `Start-Process foo.wsb` silently opens a DEFAULT sandbox:
     no mapped folders, no LogonCommand, no error. The config must be passed
     as an ARGUMENT -- `WindowsSandbox.exe <config.wsb>` -- and you can prove
     it took by checking the process command line:
       Get-CimInstance Win32_Process -Filter "Name like '%Sandbox%'" |
         Select-Object Name,CommandLine
     WindowsSandboxRemoteSession.exe must show your .wsb path.

  2. Even with the config applied, the guest on this host never reached logon:
     a LogonCommand of `shutdown /s /t 20` left the session alive 350s later,
     and two earlier sessions crashed WindowsSandboxServer.exe with
     0xc00000fd (stack overflow) in ntdll. Watch for the sentinel this script
     names; if it never appears, the sandbox -- not the product -- is what is
     broken, and the run has to be driven by hand from the sandbox window
     using docs/3T2PGT4/fresh-vm-run.md Phase C.
=============================================================================
#>
param(
  [Parameter(Mandatory=$true)][string]$Installer,
  [Parameter(Mandatory=$true)][string]$RuntimeDir,
  [string]$RunDirectory = (Join-Path $env:TEMP ('vint-vm-' + [guid]::NewGuid())),
  [int]$TimeoutMinutes = 30
)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not (Test-Path 'C:\Windows\System32\WindowsSandbox.exe')) {
  throw "WindowsSandbox.exe is absent: enable Containers-DisposableClientVM and reboot (see docs/3T2PGT4/fresh-vm-run.md Phase A)."
}
foreach ($p in @($Installer, $RuntimeDir)) { if (-not (Test-Path $p)) { throw "not found: $p" } }

# A new directory keeps prior runs intact and makes stale success markers impossible.
$root = New-Item -Path $RunDirectory -ItemType Directory
$Share = (New-Item -Path (Join-Path $root.FullName 'input') -ItemType Directory).FullName
$Out = (New-Item -Path (Join-Path $root.FullName 'evidence') -ItemType Directory).FullName
Write-Host "Evidence directory: $Out"
Copy-Item -LiteralPath $Installer -Destination $Share
Copy-Item -LiteralPath (Join-Path $RuntimeDir 'test\clean-room-verify.js') -Destination $Share
foreach ($script in @('run-vm.ps1', 'launch.cmd')) {
  Copy-Item -LiteralPath (Join-Path $here $script) -Destination $Share
}
[xml]$config = Get-Content -LiteralPath (Join-Path $here 'vint.wsb') -Raw
$folders = $config.Configuration.MappedFolders.MappedFolder
$folders[0].HostFolder = $Share
$folders[1].HostFolder = $Out
$configPath = Join-Path $root.FullName 'vint.wsb'
$config.Save($configPath)

# Fail BEFORE burning a sandbox cycle on a script the guest cannot parse.
$tok = $null; $err = $null
[void][System.Management.Automation.Language.Parser]::ParseFile((Join-Path $Share 'run-vm.ps1'), [ref]$tok, [ref]$err)
if ($err -and $err.Count) { $err | ForEach-Object { Write-Host ("  line {0}: {1}" -f $_.Extent.StartLineNumber, $_.Message) }; throw "run-vm.ps1 has $($err.Count) parse error(s)" }
Write-Host "run-vm.ps1 parses clean ($($tok.Count) tokens)"

Start-Process 'C:\Windows\System32\WindowsSandbox.exe' -ArgumentList ('"{0}"' -f $configPath)

$deadline = (Get-Date).AddMinutes($TimeoutMinutes)
Write-Host "waiting for $Out\DONE (deadline $deadline)"
while ((Get-Date) -lt $deadline) {
  if (Test-Path (Join-Path $Out 'DONE')) {
    Write-Host ("DONE -> {0}" -f (Get-Content (Join-Path $Out 'DONE') -Raw).Trim())
    Get-ChildItem $Out | Select-Object Name, Length | Format-Table -AutoSize
    $report = Get-Content -LiteralPath (Join-Path $Out 'result.json') -Raw | ConvertFrom-Json
    $failed = @($report.checks | Where-Object { $_.ok -ne $true })
    if ($report.total -le 0 -or $report.passed -ne $report.total -or
        $report.total -ne $report.checks.Count -or $failed.Count -gt 0 -or
        $report.verifier -ne '42/42') { throw "Guest checks failed. See $Out" }
    foreach ($file in @('fresh-vm-transcript.txt', 'verifier-output.txt')) {
      if ((Get-Item -LiteralPath (Join-Path $Out $file)).Length -eq 0) { throw "Empty evidence: $file" }
    }
    exit 0
  }
  Start-Sleep -Seconds 20
}
Write-Warning "No completed guest run after $TimeoutMinutes minutes. Inspect $Out and the sandbox window."
exit 3
