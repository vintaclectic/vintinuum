# =============================================================================
# run-vm.ps1 -- the RECORDED pristine-Windows run that closes task 3T2PGT4.
# Runs INSIDE a Windows Sandbox guest (a genuinely fresh Windows image) as the
# .wsb LogonCommand, with C:\share mapped read-only (installer + payload) and
# C:\out mapped read-write (the evidence it writes back to the host).
# ASCII ONLY, shipped with a UTF-8 BOM -- PowerShell 5.1 mis-decodes any
# multi-byte character in a BOM-less .ps1 (measured 2026-12-09, see
# provision-node.ps1's encoding rule).
# =============================================================================
$ErrorActionPreference = 'Continue'
if ($env:USERNAME -ne 'WDAGUtilityAccount') { throw 'Run inside the disposable Windows Sandbox guest.' }
$OUT   = 'C:\out'
$SHARE = 'C:\share'
$results = New-Object System.Collections.ArrayList

function Chk($name, $ok, $detail) {
  $tag = if ($ok) { 'PASS' } else { 'FAIL' }
  Write-Host ("{0}  {1}" -f $tag, $name)
  if ($detail) { Write-Host ("        -> {0}" -f $detail) }
  [void]$results.Add([pscustomobject]@{ name = $name; ok = [bool]$ok; detail = "$detail" })
}
function Sect($t) { Write-Host ""; Write-Host ("-- {0} {1}" -f $t, ('-' * [Math]::Max(0, 60 - $t.Length))) }
function JsonOf($text) { try { return ($text | ConvertFrom-Json) } catch { return $null } }

try {
  Start-Transcript -Path (Join-Path $OUT 'fresh-vm-transcript.txt') -Force | Out-Null
} catch { Write-Host "transcript unavailable: $($_.Exception.Message)" }

try {
  Write-Host "==================================================================="
  Write-Host " VINTINUUM DESKTOP STAGE 3 -- PRISTINE WINDOWS SANDBOX RUN (3T2PGT4)"
  Write-Host ("  started : {0}" -f (Get-Date -Format o))
  Write-Host ("  OS      : {0}" -f (Get-CimInstance Win32_OperatingSystem).Caption)
  Write-Host ("  build   : {0}" -f (Get-CimInstance Win32_OperatingSystem).BuildNumber)
  Write-Host ("  host    : {0}" -f $env:COMPUTERNAME)
  Write-Host ("  user    : {0}" -f (whoami))
  Write-Host ("  elevated: {0}" -f ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator))
  Write-Host "==================================================================="

  $INST = Join-Path $env:LOCALAPPDATA 'Vintinuum'
  $DATA = Join-Path $env:LOCALAPPDATA 'com.vintaclectic.vintinuum'

  # ---------------------------------------------------------------- A. BARE
  Sect 'A. BARE MACHINE -- prove nothing is here before we install'
  $nodeCmd = (Get-Command node -ErrorAction SilentlyContinue)
  Chk 'no node on PATH on the fresh image' (-not $nodeCmd) ("Get-Command node -> {0}" -f $(if ($nodeCmd) { $nodeCmd.Source } else { 'nothing' }))
  Chk 'no Node installation on the fresh image' (-not (Test-Path 'C:\Program Files\nodejs')) ("Test-Path 'C:\Program Files\nodejs' -> {0}" -f (Test-Path 'C:\Program Files\nodejs'))
  Chk 'no Vintinuum program directory before install' (-not (Test-Path $INST)) ("Test-Path {0} -> {1}" -f $INST, (Test-Path $INST))
  Chk 'no Vintinuum data root before install' (-not (Test-Path $DATA)) ("Test-Path {0} -> {1}" -f $DATA, (Test-Path $DATA))
  Chk 'no development checkout on the fresh image' ((-not (Test-Path 'C:\vint-stage3')) -and (-not (Test-Path 'C:\Users\VINTA'))) 'C:\vint-stage3 and the developer profile are both absent'
  $wv = $null
  foreach ($k in @('HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}',
                   'HKLM:\SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}')) {
    $p = (Get-ItemProperty $k -ErrorAction SilentlyContinue).pv
    if ($p) { $wv = $p; break }
  }
  Write-Host ("INFO  WebView2 runtime version on the fresh image: '{0}'" -f $wv)

  # ------------------------------------------------------------- B. INSTALL
  Sect 'B. INSTALL -- the shipped NSIS installer, silent, no checkout'
  $setup = Get-ChildItem (Join-Path $SHARE '*-setup.exe') | Select-Object -First 1
  Write-Host ("installer: {0} ({1} bytes, sha256 {2})" -f $setup.FullName, $setup.Length, (Get-FileHash $setup.FullName -Algorithm SHA256).Hash.ToLower())
  $p = Start-Process $setup.FullName -ArgumentList '/S' -Wait -PassThru
  Chk 'silent install exits 0' ($p.ExitCode -eq 0) ("{0} /S -> exit {1}" -f $setup.Name, $p.ExitCode)
  Chk 'the program landed in the per-user install root' (Test-Path (Join-Path $INST 'Vintinuum.exe')) ("{0}\Vintinuum.exe present" -f $INST)
  $rt = Join-Path $INST 'runtime'
  $need = @('vintctl.js', 'workspace-service.js', 'NODE-PIN.json', 'provision-node.ps1', 'release.json', 'lib\paths.js', 'lib\portpick.js', 'lib\releases.js', 'lib\store.js', 'lib\treekill.js')
  $missing = @($need | Where-Object { -not (Test-Path (Join-Path $rt $_)) })
  Chk 'the whole runtime payload shipped inside the installer' ($missing.Count -eq 0) ("{0}/{1} payload files present under {2}{3}" -f ($need.Count - $missing.Count), $need.Count, $rt, $(if ($missing.Count) { "; MISSING: $($missing -join ', ')" } else { '' }))
  $reg = Get-ItemProperty 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like '*Vintinuum*' } | Select-Object -First 1
  Chk 'the installer registered an uninstall entry' ($null -ne $reg) ("DisplayName='{0}' InstallLocation='{1}'" -f $reg.DisplayName, $reg.InstallLocation)

  # ----------------------------------------------------------- C. PROVISION
  Sect 'C. PROVISION -- fetch + SHA256-verify the pinned Node on a bare box'
  $pin = Get-Content (Join-Path $rt 'NODE-PIN.json') -Raw | ConvertFrom-Json
  $art = $pin.artifacts.'win-x64'
  $nodeDest = Join-Path $DATA ('runtime\node-' + $pin.version)
  $prov = Start-Process powershell.exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $rt 'provision-node.ps1'),
    '-Url', $art.url, '-Sha256', $art.sha256, '-Dest', $nodeDest, '-ExeRel', ($art.exe_rel -replace '/', '\')) -Wait -PassThru -NoNewWindow
  $node = Join-Path $nodeDest ($art.exe_rel -replace '/', '\')
  Chk ("pinned Node {0} provisioned and sha256-verified on a box with no Node" -f $pin.version) (($prov.ExitCode -eq 0) -and (Test-Path $node)) ("provision-node.ps1 -> exit {0}; node at {1}" -f $prov.ExitCode, $node)
  $nv = if (Test-Path $node) { (& $node --version 2>&1 | Out-String).Trim() } else { '<absent>' }
  Chk 'the provisioned runtime executes and reports the pinned version' ($nv -eq ("v" + $pin.version)) ("{0} --version -> {1}" -f $node, $nv)

  # --------------------------------------------------------------- D. START
  Sect 'D. START -- release install, activate, start the ONE service'
  $env:VINTINUUM_DATA_ROOT = $null
  $ir = (& $node (Join-Path $rt 'vintctl.js') install-release --version '0.3.0' --from $rt --json 2>&1 | Out-String)
  $irj = JsonOf $ir
  Chk 'install-release 0.3.0 from the installed payload' ($null -ne $irj -and $irj.ok) ("vintctl install-release -> {0}" -f $ir.Trim())
  $ac = (& $node (Join-Path $rt 'vintctl.js') activate --version '0.3.0' --json 2>&1 | Out-String)
  $acj = JsonOf $ac
  Chk 'activate 0.3.0' ($null -ne $acj -and $acj.ok) ("vintctl activate -> current={0}" -f $acj.version)
  $st = (& $node (Join-Path $rt 'vintctl.js') start --json 2>&1 | Out-String)
  $stj = JsonOf $st
  Chk 'the service starts on a conflict-free port' ($null -ne $stj -and $stj.ok -and $stj.port -gt 0) ("vintctl start -> pid={0} port={1} version={2}" -f $stj.pid, $stj.port, $stj.version)
  Chk 'it started under the PINNED runtime, not a host node' ($null -ne $stj -and $stj.node_source -eq 'pinned') ("node_source={0} node={1}" -f $stj.node_source, $stj.node)
  $port = $stj.port
  $health = $null
  try { $health = (Invoke-WebRequest ("http://127.0.0.1:{0}/api/health" -f $port) -UseBasicParsing -TimeoutSec 10) } catch { }
  Chk '/api/health answers 200 on the chosen port' ($null -ne $health -and $health.StatusCode -eq 200) ("GET http://127.0.0.1:{0}/api/health -> {1} {2}" -f $port, $health.StatusCode, ($health.Content -replace "`r?`n", ' '))

  $taskId = $null
  try {
    $body = '{"source":"desktop","kind":"fresh_vm_probe","title":"pristine Windows Sandbox probe","input":{"outcome":"prove user data survives uninstall","acceptance":"the line is still in work_tasks.jsonl after the uninstaller runs"}}'
    $cr = Invoke-WebRequest ("http://127.0.0.1:{0}/api/work/tasks" -f $port) -Method POST -ContentType 'application/json' -Body $body -UseBasicParsing -TimeoutSec 10
    $taskId = ($cr.Content | ConvertFrom-Json).task.id
  } catch { Write-Host "task POST failed: $($_.Exception.Message)" }
  Chk 'a real user task round-trips through the installed service' ([bool]$taskId) ("POST /api/work/tasks -> id {0}" -f $taskId)

  # ----------------------------------------------------------------- E. GUI
  Sect 'E. GUI -- the Tauri window (the WebView2 question a clean room cannot answer)'
  $gui = Start-Process (Join-Path $INST 'Vintinuum.exe') -PassThru
  $title = ''; $alive = $false
  for ($i = 0; $i -lt 12; $i++) {
    Start-Sleep -Seconds 3
    $pr = Get-Process -Id $gui.Id -ErrorAction SilentlyContinue
    if ($pr) { $alive = $true; $pr.Refresh(); if ($pr.MainWindowTitle) { $title = $pr.MainWindowTitle; break } } else { $alive = $false; break }
  }
  Chk 'the GUI process stays alive on a fresh image (no missing-runtime crash)' $alive ("Vintinuum.exe pid {0} alive after launch: {1}" -f $gui.Id, $alive)
  Chk 'the GUI acquired a titled top-level window' ([bool]$title) ("MainWindowTitle -> '{0}'" -f $title)
  if ($alive) { Stop-Process -Id $gui.Id -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Seconds 2

  # ---------------------------------------------------------------- F. STOP
  Sect 'F. STOP -- clean shutdown and port release'
  $sp = (& $node (Join-Path $rt 'vintctl.js') stop --json 2>&1 | Out-String)
  $spj = JsonOf $sp
  Chk 'stop reports success' ($null -ne $spj -and $spj.ok) ("vintctl stop -> {0}" -f $sp.Trim())
  $stat = (& $node (Join-Path $rt 'vintctl.js') status --json 2>&1 | Out-String)
  $statj = JsonOf $stat
  Chk 'status reports not-running after stop' ($null -ne $statj -and $statj.running -eq $false) ("vintctl status -> running={0}" -f $statj.running)
  $listen = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue
  Chk 'the port is released after stop' ($null -eq $listen) ("Get-NetTCPConnection -LocalPort {0} -State Listen -> {1}" -f $port, $(if ($listen) { 'still listening' } else { 'nothing' }))

  # ------------------------------------------------------------- G. HARNESS
  Sect 'G. FULL HARNESS -- the 42-check run against the INSTALLED payload'
  $verifyPayload = 'C:\run\installed-runtime'
  Copy-Item -LiteralPath $rt -Destination $verifyPayload -Recurse
  New-Item -ItemType Directory (Join-Path $verifyPayload 'test') | Out-Null
  Copy-Item (Join-Path $SHARE 'clean-room-verify.js') (Join-Path $verifyPayload 'test\clean-room-verify.js') -Force
  $vout = (& $node (Join-Path $verifyPayload 'test\clean-room-verify.js') --root 'C:\vm-room' 2>&1 | Out-String)
  $vexit = $LASTEXITCODE
  Set-Content -Path (Join-Path $OUT 'verifier-output.txt') -Value $vout -Encoding UTF8
  $m = [regex]::Match($vout, 'RESULT:\s*(\d+)/(\d+) checks passed')
  $tally = if ($m.Success) { ("{0}/{1}" -f $m.Groups[1].Value, $m.Groups[2].Value) } else { 'unparsed' }
  Chk 'clean-room-verify.js passes every check against the installed payload' (($vexit -eq 0) -and $m.Success -and ($m.Groups[1].Value -eq $m.Groups[2].Value)) ("node runtime\test\clean-room-verify.js --root C:\vm-room -> exit {0}, RESULT {1}" -f $vexit, $tally)
  Write-Host ("full verifier output saved to {0}\verifier-output.txt ({1} chars)" -f $OUT, $vout.Length)

  # ----------------------------------------------------------- H. UNINSTALL
  Sect 'H. UNINSTALL -- remove the product, keep the user data by design'
  $dataKeepProbe = Join-Path $DATA 'data'
  $u = Get-ChildItem $INST -Filter 'uninstall*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
  Chk 'the installer shipped an uninstaller' ($null -ne $u) ("{0}" -f $(if ($u) { $u.FullName } else { 'not found' }))
  $up = Start-Process $u.FullName -ArgumentList '/S' -Wait -PassThru
  Start-Sleep -Seconds 4
  Chk 'silent uninstall exits 0' ($up.ExitCode -eq 0) ("{0} /S -> exit {1}" -f $u.Name, $up.ExitCode)
  Chk 'the program directory is gone after uninstall' (-not (Test-Path $INST)) ("Test-Path {0} -> {1}" -f $INST, (Test-Path $INST))
  Chk 'the installed releases are gone after uninstall' (-not (Test-Path (Join-Path $DATA 'releases'))) ("Test-Path {0}\releases -> {1}" -f $DATA, (Test-Path (Join-Path $DATA 'releases')))
  Chk 'the provisioned runtime is gone after uninstall' (-not (Test-Path (Join-Path $DATA 'runtime'))) ("Test-Path {0}\runtime -> {1}" -f $DATA, (Test-Path (Join-Path $DATA 'runtime')))
  $jsonl = Join-Path $DATA 'data\work_tasks.jsonl'
  $survived = (Test-Path $jsonl) -and $taskId -and ((Get-Content $jsonl -Raw) -match [regex]::Escape($taskId))
  Chk 'the user work queue SURVIVES uninstall by design (purge is opt-in)' $survived ("{0} still contains task {1}: {2}" -f $jsonl, $taskId, $survived)
  $listen2 = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue
  Chk 'no Vintinuum listener survives uninstall' ($null -eq $listen2) ("Get-NetTCPConnection -LocalPort {0} -> {1}" -f $port, $(if ($listen2) { 'still listening' } else { 'nothing' }))
  Chk 'no Vintinuum process survives uninstall' ($null -eq (Get-Process -Name 'Vintinuum' -ErrorAction SilentlyContinue)) 'Get-Process Vintinuum -> nothing'
  $reg2 = Get-ItemProperty 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like '*Vintinuum*' }
  Chk 'the uninstall registry entry is removed' ($null -eq $reg2) ("Uninstall key for Vintinuum -> {0}" -f $(if ($reg2) { 'still present' } else { 'removed' }))
}
catch {
  Chk 'the run completed without an unhandled error' $false ("EXCEPTION: {0}`n{1}" -f $_.Exception.Message, $_.ScriptStackTrace)
}
finally {
  $p1 = @($results | Where-Object { $_.ok }).Count
  $tot = $results.Count
  Write-Host ""
  Write-Host ("=" * 67)
  Write-Host ("VM RESULT: {0}/{1} sandbox checks passed{2}" -f $p1, $tot, $(if ($p1 -lt $tot) { (", " + ($tot - $p1) + " FAILED") } else { '' }))
  Write-Host ("finished  : {0}" -f (Get-Date -Format o))
  Write-Host ("=" * 67)
  if ($p1 -lt $tot) { Write-Host "FAILURES:"; $results | Where-Object { -not $_.ok } | ForEach-Object { Write-Host ("  FAIL {0} -> {1}" -f $_.name, $_.detail) } }
  try {
    [pscustomobject]@{ passed = $p1; total = $tot; webview2 = "$wv"; port = "$port"; verifier = "$tally"; checks = $results } |
      ConvertTo-Json -Depth 5 | Set-Content -Path (Join-Path $OUT 'result.json') -Encoding UTF8
  } catch { Write-Host "could not write result.json: $($_.Exception.Message)" }
  try { Stop-Transcript | Out-Null } catch { }
  Set-Content -Path (Join-Path $OUT 'DONE') -Value ("{0}/{1}" -f $p1, $tot) -Encoding ASCII
  Start-Sleep -Seconds 3
  if ($env:USERNAME -eq 'WDAGUtilityAccount') { shutdown.exe /s /t 5 /f }
}
