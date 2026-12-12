# Fresh-Windows-VM run — the last gate on Stage 3 (task 3T2PGT4)

Everything in Stage 3 is already proven on a **real Windows 11 Pro host** in a
clean room: 42/42 checks, transcript at
`docs/3T2PGT4/windows-cleanroom-transcript.md`. This runbook closes the one
remaining gap — a **pristine OS image**, so nothing machine-wide that this
development box happens to have can be mistaken for something the installer
provides.

**The specific risk being retired:** the Tauri shell needs the **WebView2
Runtime**. This host has it (version `158.0.4370.61`, verified 2026-12-09), and
Windows 11 ships it by default, but the NSIS bundle's WebView2 bootstrapper
behaviour has NOT been observed on a machine that lacks it. That, plus "no Node
anywhere on the box", is what a fresh image proves and a clean room cannot.

**Time:** ~12 minutes once Windows Sandbox is enabled (one reboot).
**Cost:** $0 — Windows Sandbox is included with Windows 11 **Pro**, which this
machine runs (verified: `Get-CimInstance Win32_OperatingSystem` → "Microsoft
Windows 11 Pro").

---

---

## ⛔ READ THIS FIRST — what a 2026-12-12 attempt MEASURED on this host

A seat tried to execute this runbook end to end, headlessly, on 2026-12-12 and
**could not**. Four facts were measured, not inferred, and each one would have
cost the next agent an hour:

1. **Phase A is DONE.** The reboot happened (`LastBootUpTime` →
   `2026-12-11 19:00:28`), `Containers-DisposableClientVM` took effect, and
   `C:\Windows\System32\WindowsSandbox.exe` now **exists**. `CmService` is
   `Running`. Edition is `Microsoft Windows 11 Pro`. **Skip Phase A entirely.**
2. **`.wsb` has NO file association on this machine**, so `Start-Process
   vint.wsb` opens a **DEFAULT** sandbox — no mapped folders, no LogonCommand,
   no error message, nothing produced. Measured: `assoc .wsb` → *"File
   association not found for extension .wsb"*, while `ftype Windows.Sandbox` →
   `%SystemRoot%\System32\WindowsSandbox.exe "%1"` is registered. **The config
   must be passed as an argument:**
   `Start-Process 'C:\Windows\System32\WindowsSandbox.exe' -ArgumentList '<path>\vint.wsb'`
   Prove it took, every time, before you wait on anything:
   ```powershell
   Get-CimInstance Win32_Process -Filter "Name like '%Sandbox%'" | Select-Object Name,CommandLine
   ```
   `WindowsSandboxRemoteSession.exe` must show your `.wsb` path. (It did, once
   the argument form was used.)
3. **With the config applied, the guest still never reached logon.** The
   decisive test: a `.wsb` with **no mapped folder at all** and
   `<Command>cmd.exe /c shutdown /s /t 20 /f</Command>` — if logon were
   reached, the session would end ~20s in. It was **still alive 350 s later**.
   A read-write mapped folder was likewise never written in 13 minutes. So
   `<LogonCommand>` does not execute here, and **no automated run is possible
   from a non-interactive seat** until that changes.
4. **Two sessions crashed Windows Sandbox itself.** `Application Error` 1000:
   `WindowsSandboxServer.exe` version `0.8.114.0`, faulting module
   `ntdll.dll`, **exception `0xc00000fd` (stack overflow)**. A bare
   `WindowsSandbox.exe` with no config stayed up >150 s, so the app starts —
   it is the configured session that dies or stalls.

**What this means for whoever picks this up:**

- **An interactive Sandbox session is another option.** If the guest reaches a desktop, follow Phase C. No interactive run has been recorded.
- **Or make the LogonCommand fire** and the whole thing is one command:
  `desktop-runtime/test/fresh-vm/stage-and-launch.ps1` stages the share,
  parse-checks the guest script, launches with the **argument** form, uses a new per-run evidence directory, and waits for `C:\out\DONE`. The guest-side
  script `desktop-runtime/test/fresh-vm/run-vm.ps1` performs the entire
  recorded run (bare-machine evidence → silent install → pinned-Node provision
  → start/health/task round-trip → **GUI window** → stop → the full 42-check
  harness against the *installed* payload → silent uninstall → leftover sweep)
  and writes `fresh-vm-transcript.txt`, `verifier-output.txt`, `result.json`
  and `DONE` back to the host. The launcher checks the result counts and requires both transcripts. A window title records window creation only. Confirm the rendered workspace visually in C7.
- **Free RAM was 5.9 GB of 31.9 GB** at the time (WSL holds most of the rest).
  If the stall is resource starvation, `wsl --shutdown` before launching the
  sandbox is the cheapest thing to try first.
- **Hyper-V (Phase A-alt) is closed to an unelevated seat**: `hcsdiag list` →
  *"Insufficient privileges. Only administrators or users that are members of
  the Hyper-V Administrators user group…"*. It needs elevation plus an ISO.

The launcher now requests 4 GiB after the 8 GiB attempt on a host with 5.9 GB free. Guest startup with this setting remains unverified. The host output directory contained only the probe configuration on recheck.

---

## Why Windows Sandbox and not Hyper-V

Verified on this host 2026-12-09:

| Option | State here | Verdict |
|---|---|---|
| **Windows Sandbox** (`Containers-DisposableClientVM`) | **Disabled**, but available on Win 11 Pro | **Use this.** A disposable, genuinely pristine Windows image every launch. No ISO, no licence, no disk to manage. Needs one reboot to enable. |
| **Hyper-V** (`Microsoft-Hyper-V-All`) | **Enabled**, but `Get-VM` → no VMs and no `.iso` found | Fallback only. Needs a Windows ISO you do not currently have, a licence, and a 30–60 minute guest install. |

Sandbox is the right tool: its whole purpose is a throwaway clean Windows.

---

## Phase A — enable Windows Sandbox (ALREADY STAGED — you only need the reboot)

> **Status 2026-12-09, done for you:**
> `Enable-WindowsOptionalFeature -Online -FeatureName Containers-DisposableClientVM -NoRestart`
> has already been run on this machine. Verified immediately after:
> `State : Enabled`, `RestartNeeded : True`, and
> `C:\Windows\System32\WindowsSandbox.exe` not yet present (it appears on the
> next boot). **`-NoRestart` was used deliberately so the reboot is your call —
> a reboot kills every running council seat.**
>
> So Phase A reduces to: **reboot when it suits you, then run step A6 to
> confirm, and go to Phase B.**
>
> To undo it instead:
> `Disable-WindowsOptionalFeature -Online -FeatureName Containers-DisposableClientVM -NoRestart`
>
> Steps A1–A5 below are kept for the record and for any other machine.

### The original one-time steps (already done here)

**A1.** Open an **elevated** PowerShell: press `Win`, type `powershell`,
right-click **Windows PowerShell**, choose **Run as administrator**, and accept
the UAC prompt.

**A2.** Confirm the edition supports it. Run:
```powershell
(Get-CimInstance Win32_OperatingSystem).Caption
```
Expect `Microsoft Windows 11 Pro` (or Enterprise/Education). **If it says Home**,
Sandbox is not available — stop here and use Phase A-alt below instead.

**A3.** Confirm hardware virtualisation is on. Run:
```powershell
(Get-CimInstance Win32_ComputerSystem).HypervisorPresent
```
Expect `True`. **If `False`**, enable Intel VT-x / AMD-V in the BIOS/UEFI first
(reboot → firmware setup → CPU/Advanced → Virtualization Technology → Enabled).

**A4.** Stage the feature **without** rebooting, so you choose when the reboot
happens (a reboot kills every running council seat):
```powershell
Enable-WindowsOptionalFeature -Online -FeatureName Containers-DisposableClientVM -NoRestart
```
Expect `RestartNeeded : True`. If it errors with "feature name not recognized",
re-check A2 — that is the Home-edition symptom.

**A5.** Reboot **when it suits you**:
```powershell
Restart-Computer
```

**A6.** After the reboot, confirm:
```powershell
Get-WindowsOptionalFeature -Online -FeatureName Containers-DisposableClientVM |
  Select-Object -ExpandProperty State      # expect: Enabled
Test-Path 'C:\Windows\System32\WindowsSandbox.exe'   # expect: True
```
**If `State` is `Enabled` but the exe is missing**, run `sfc /scannow`, then
`DISM /Online /Cleanup-Image /RestoreHealth`, and reboot once more.

### Phase A-alt — Hyper-V, only if Sandbox is unavailable
1. Download a Windows 11 ISO from `https://www.microsoft.com/software-download/windows11`.
2. `New-VM -Name vint-fresh -MemoryStartupBytes 4GB -Generation 2 -NewVHDPath C:\VMs\vint-fresh.vhdx -NewVHDSizeBytes 64GB`
3. `Add-VMDvdDrive -VMName vint-fresh -Path <path-to.iso>`, then set the DVD first in `Set-VMFirmware -VMName vint-fresh -FirstBootDevice (Get-VMDvdDrive -VMName vint-fresh)`.
4. `Start-VM vint-fresh`, install Windows, then continue from **Phase B step B4**, copying the installer in over an SMB share or a mounted VHD rather than a Sandbox mapped folder.

---

## Phase B — build the installer and run it in the sandbox

**B1.** Apply the Stage 3 patch to the desktop repo (skip if already applied):
```bash
cd ~/vintinuum-desktop
git checkout -b stage3-release-gate
git am < ~/vintinuum/docs/3T2PGT4/vintinuum-desktop-stage3.patch
```
**If `git am` reports a conflict**, the desktop repo has moved since
2026-12-09 — resolve against the newer `src-tauri/src/lib.rs` rather than
forcing the patch, then re-run Phase C before trusting the result.

**B2.** Build the NSIS installer (on **Windows**, not in WSL — the MSVC
toolchain and the bundler are Windows-side):
```powershell
cd <the desktop repo on a Windows path, e.g. C:\vint-stage3\desktop>
$env:PATH = "$env:USERPROFILE\.cargo\bin;C:\Program Files\nodejs;$env:PATH"
npm install --no-audit --no-fund
npx --yes tauri build
```
**If it fails with `Additional properties are not allowed`**, something added a
comment key to `tauri.conf.json` — see `desktop-runtime/shell/RESOURCES.md`;
Tauri's schema forbids extra properties.
**If it fails on a missing icon**, `bundle.icon` names a file absent from
`src-tauri/icons/` — remove that entry.

**B3.** Find the installer. It lands at:
```
src-tauri\target\release\bundle\nsis\Vintinuum_0.3.0_x64-setup.exe
```
Confirm it exists and note its size:
```powershell
Get-Item src-tauri\target\release\bundle\nsis\*-setup.exe | Select-Object FullName,Length
```

**B4.** Copy the installer **and** the verifier to a folder you will map into the
sandbox:
```powershell
New-Item -ItemType Directory -Force C:\vint-vm-share | Out-Null
Copy-Item src-tauri\target\release\bundle\nsis\*-setup.exe C:\vint-vm-share\ -Force
Copy-Item desktop-runtime\test\clean-room-verify.js C:\vint-vm-share\ -Force
Copy-Item desktop-runtime -Destination C:\vint-vm-share\desktop-runtime -Recurse -Force
```

**B5.** Write the sandbox configuration. The folder is mapped **read-only** on
purpose, so nothing the guest does can write back to the host:
```powershell
@'
<Configuration>
  <VGpu>Disable</VGpu>
  <Networking>Enable</Networking>
  <MappedFolders>
    <MappedFolder>
      <HostFolder>C:\vint-vm-share</HostFolder>
      <SandboxFolder>C:\share</SandboxFolder>
      <ReadOnly>true</ReadOnly>
    </MappedFolder>
  </MappedFolders>
</Configuration>
'@ | Set-Content C:\vint-vm-share\vint.wsb -Encoding UTF8
```
`<Networking>Enable</Networking>` is **required** — the runtime downloads the
pinned Node from `nodejs.org` on first run.

**B6.** Launch the pristine guest:
```powershell
Start-Process C:\vint-vm-share\vint.wsb
```
A clean Windows desktop opens. It has no Node, no Rust, no repo, and no
Vintinuum — which is exactly the point.

---

## Phase C — the recorded run, inside the sandbox

Do all of this **in the sandbox window**, in an elevated PowerShell there
(Start → type `powershell` → Run as administrator).

**C1.** Start a transcript so the whole run is recorded:
```powershell
Start-Transcript -Path C:\vm-run.log
```

**C2.** Prove the guest is genuinely bare — this is the evidence that matters:
```powershell
Get-Command node -ErrorAction SilentlyContinue        # expect: nothing
Test-Path 'C:\Program Files\nodejs'                   # expect: False
Test-Path "$env:LOCALAPPDATA\Vintinuum"               # expect: False (program)
Test-Path "$env:LOCALAPPDATA\com.vintaclectic.vintinuum"  # expect: False (data)
(Get-ItemProperty 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}' -ErrorAction SilentlyContinue).pv
```
Record whatever the last line prints. If it prints **nothing**, WebView2 is
absent — and the next step is the real test of whether the NSIS bundle installs
it. Either answer is a useful result; write down which you got.

**C3.** **INSTALL.** Run the installer silently and check its exit code:
```powershell
$p = Start-Process C:\share\Vintinuum_0.3.0_x64-setup.exe -ArgumentList '/S' -Wait -PassThru
"installer exit: $($p.ExitCode)"      # expect: 0
```
**If it exits non-zero**, re-run it *without* `/S` to see the dialog and the
error. A WebView2 failure here is the single most likely finding of this whole
exercise — capture the exact message.

**C4.** Confirm the install landed with no checkout anywhere:
```powershell
$app = "$env:LOCALAPPDATA\Vintinuum"
Get-ChildItem $app | Select-Object Name
Get-ChildItem "$app\runtime" -Recurse -File | Select-Object -ExpandProperty Name
```
Expect `Vintinuum.exe` plus `runtime\{vintctl.js, workspace-service.js,
NODE-PIN.json, provision-node.ps1, lib\*.js}`.

**C5.** **START** the service through the shipped runtime, exactly as the app
does. This also provisions and SHA256-verifies the pinned Node:
```powershell
$rt = "$env:LOCALAPPDATA\Vintinuum\runtime"
powershell -NoProfile -ExecutionPolicy Bypass -File "$rt\provision-node.ps1" `
  -Url (Get-Content "$rt\NODE-PIN.json" | ConvertFrom-Json).artifacts.'win-x64'.url `
  -Sha256 (Get-Content "$rt\NODE-PIN.json" | ConvertFrom-Json).artifacts.'win-x64'.sha256 `
  -Dest "$env:LOCALAPPDATA\com.vintaclectic.vintinuum\runtime\node-22.22.0" `
  -ExeRel 'node-v22.22.0-win-x64\node.exe'
$node = "$env:LOCALAPPDATA\com.vintaclectic.vintinuum\runtime\node-22.22.0\node-v22.22.0-win-x64\node.exe"
& $node "$rt\vintctl.js" install-release --version 0.3.0 --from $rt --json
& $node "$rt\vintctl.js" activate --version 0.3.0 --json
& $node "$rt\vintctl.js" start --json
```
Expect the `start` JSON to carry `"ok": true`, a `pid`, a `port`, and
`"node_source": "pinned"`. **If provisioning fails on the download**, the
sandbox has no network — go back to B5 and check `<Networking>Enable</Networking>`.

**C6.** Hit the service and confirm the port:
```powershell
$port = (Get-Content "$env:LOCALAPPDATA\com.vintaclectic.vintinuum\state\service.json" | ConvertFrom-Json).port
(Invoke-WebRequest "http://127.0.0.1:$port/api/health" -UseBasicParsing).Content
```
Expect `{"ok":true,"service":"vintinuum-workspace",…}`.

**C7.** Launch the **GUI** — the one thing the headless clean room never
exercised. This is where a missing WebView2 would show itself:
```powershell
Start-Process "$env:LOCALAPPDATA\Vintinuum\Vintinuum.exe"
```
Expect a window that reaches the workspace UI, and a tray icon with **Open /
Restart Service / Roll Back Last Update / Quit**. **If the window is blank or
errors**, that is the WebView2 finding — record the message verbatim.

**C8.** Run the full 42-check harness against the *installed* product:
```powershell
& $node C:\share\clean-room-verify.js --root C:\vm-room
"verifier exit: $LASTEXITCODE"      # expect: 0, and 42/42
```

**C9.** **STOP, UPGRADE, ROLLBACK** are all covered by C8. To exercise stop by
hand as well:
```powershell
& $node "$rt\vintctl.js" stop --json         # expect ok:true, port_released:true
& $node "$rt\vintctl.js" status --json       # expect running:false
```

**C10.** **UNINSTALL** and prove nothing survives:
```powershell
$u = Get-ChildItem "$env:LOCALAPPDATA\Vintinuum" -Filter 'uninstall*.exe' | Select-Object -First 1
$p = Start-Process $u.FullName -ArgumentList '/S' -Wait -PassThru
"uninstaller exit: $($p.ExitCode)"                        # expect: 0
Test-Path "$env:LOCALAPPDATA\Vintinuum"          # expect: False
Test-Path "$env:LOCALAPPDATA\com.vintaclectic.vintinuum\runtime"   # expect: False
Test-Path "$env:LOCALAPPDATA\com.vintaclectic.vintinuum\releases"  # expect: False
Test-Path "$env:LOCALAPPDATA\com.vintaclectic.vintinuum\data"      # expect: True — user data is kept BY DESIGN
Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue   # expect: nothing
```
Keeping `com.vintaclectic.vintinuum\data` is deliberate: reinstalling must not lose a user's work queue.
`vintctl uninstall --purge` is the explicit opt-in that removes it too.

**C11.** Stop recording and get the evidence off the guest **before** you close
the sandbox — a Sandbox guest is destroyed on close and the mapped folder is
read-only:
```powershell
Stop-Transcript
Get-Content C:\vm-run.log -Raw | Set-Clipboard
```
Paste it into `docs/3T2PGT4/fresh-vm-transcript.md` (a `.md`, because `.gitignore` excludes `*.log`) on the host. (Or re-map the
folder with `<ReadOnly>false</ReadOnly>` in B5 and copy the file directly, if
you would rather not use the clipboard.)

---

## What a pass means

If C3 exits 0, C5 reports `node_source: pinned`, C7 shows a real window, C8 is
42/42, and C10 leaves nothing behind, then Stage 3's acceptance is satisfied in
full and the card's remaining caveat (§6 of
`3T2PGT4-stage3-release-gate.md`) can be struck.

If C7 fails for WebView2, the fix is one line in `tauri.conf.json` —
`bundle.windows.webviewInstallMode` set to `embedBootstrapper` or
`offlineInstaller` — and then this runbook is re-run from B2. That is precisely
the finding this exercise exists to surface, and it is cheap to fix once seen.


---

## Appendix — two layout facts the real installer taught us (2026-12-09)

Both were found by *running* the built NSIS installer on the host, not by
reading Tauri's docs, and both were wrong in the first draft of this runbook:

1. **The program goes to `%LOCALAPPDATA%\Vintinuum`, not `…\Programs\Vintinuum`.**
   With `installMode: currentUser`, Tauri's `$INSTDIR` is
   `%LOCALAPPDATA%\<productName>`. Verified from the registry it writes:
   `HKCU:\…\Uninstall\*` → `InstallLocation : C:\Users\VINTA\AppData\Local\Vintinuum`.
2. **Resources flatten to `$INSTDIR\runtime`, not `$INSTDIR\resources\runtime`.**
   A `bundle.resources` mapping of `"…": "runtime/vintctl.js"` lands at
   `$INSTDIR\runtime\vintctl.js`. The Rust side agrees because Tauri's
   `resource_dir()` on Windows returns the executable's own directory.

**The consequence that mattered:** `$INSTDIR` is therefore
`%LOCALAPPDATA%\Vintinuum` — which is exactly what `lib/paths.js` originally
used as the **data root**. Program files and user data in one tree means the
NSIS uninstaller's `RMDir /r $INSTDIR` destroys the user's work queue, and
`vintctl uninstall --purge` deletes the installed program. The data root is now
`%LOCALAPPDATA%\com.vintaclectic.vintinuum` — a sibling of `$INSTDIR`, and the
same path Tauri's `app_local_data_dir()` returns, so the Rust shell and vintctl
agree instead of silently disagreeing (which they also did).
