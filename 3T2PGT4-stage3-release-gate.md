# Vintinuum one-product — Stage 3 (release gate): the bundled Windows desktop runtime

**Task:** 3T2PGT4 · **Owner:** terrapin (packaging) · **Date:** 2026-12-09
**Parent:** 474UKDQ (the one-product report) · **Depends on:** ADJ3HQK (Stage 2 shared schema)

---

## 1. What the report said was wrong, and where it actually was

The one-product report's §1 desktop row and §8 row 4 named five defects. All
five were real and all five lived in one file, `src-tauri/src/lib.rs` of the
sibling `vintinuum-desktop` repo (a single commit from 2026-07-03, untouched
since). Each was confirmed by reading the code, not inferred:

| # | Report's words | The actual code | Consequence on a clean machine |
|---|---|---|---|
| 1 | "Node/API are not bundled" | `resolve_node()` fell through to a bare `node.exe` on `PATH` | app launched, spawned nothing, sat on its splash for the full 90s health timeout |
| 2 | "development checkout dependence" | `resolve_server_js()`'s last resort was an absolute path inside the maintainer's own Linux home directory | on Windows it resolved to nothing — the app could never start |
| 3 | "fixed port 8791" | `const BRAIN_PORT: u16 = 8791;` with no probe at all | anything already holding 8791 was fatal and silent |
| 4 | "untested Windows stop behavior" | the Windows branch of `stop_brain()` was a bare `child.kill()`, with an inline admission that a job object would be needed | `TerminateProcess` on the parent leaves its children running — quitting orphaned the tree and the orphans kept the port |
| 5 | "placeholder icons" / no verified installer | no updater plugin, no versioned payload, no pointer | a bad build was terminal; the user's only recovery was finding an older installer by hand |

## 2. The shape of the fix, and the one judgement call

**DECISION: ship a small zero-dependency local workspace service plus a
Node-hosted lifecycle runtime, and *securely provision* a pinned Node rather
than bundling the brain.**

The card permits "bundles **or securely provisions** a pinned runtime", and
bundling the brain is not available: MEASURED 2026-12-09, `vintinuum-api` is
**40 GB** on disk with a **420 MB** `node_modules` and a **20,668-line**
`server.js`, and the project's own standing rule is that the live brain runs on
`brain-srv` while a second `vintinuum-api` on a user's machine is a duplicate.
So the desktop ships the **workspace/task half** of the one-product core
locally — the exact Stage 2 contract — and talks to a brain over the network
when one is configured.

Two consequences worth stating plainly, because both are load-bearing:

- **The store is append-only JSONL, not SQLite.** A `better-sqlite3` dependency
  means a native module, which means `node-gyp` or a per-ABI prebuild, which
  means an `npm install` on the user's machine at install time — exactly the
  development-checkout dependence this card exists to remove. The Node standard
  library alone is enough, so the provisioned runtime is genuinely sufficient on
  a machine that has never seen a compiler. Append-only also gives Stage 2's
  "failed attempts remain visible" guarantee for free.
- **The lifecycle lives in Node (`vintctl.js`), not in Rust.** Rust inside a GUI
  event loop is the hardest possible place to prove any of this; a CLI can be
  driven headlessly on a clean Windows box and asserted on. The Tauri shell is
  now a thin caller: provision → `vintctl start` → read the port it chose →
  point the webview at it → `vintctl stop` on quit. It never assumes a port,
  never looks for a checkout, and never decides what "running" means.

*REVERSIBLE VIA:* `git revert` on the `stage3-release-gate` branch; nothing was
force-landed on the desktop repo's `master`.

## 3. What shipped

In this repo, under `desktop-runtime/`:

| File | Role |
|---|---|
| `NODE-PIN.json` | the pinned runtime: node 22.22.0 + both digests, read from `nodejs.org/dist/v22.22.0/SHASUMS256.txt` on 2026-12-09, not from memory |
| `provision-node.ps1` / `.sh` | fetch + SHA256-verify + extract. **Fails closed**: a mismatch deletes the download and exits non-zero |
| `lib/portpick.js` | port **conflict detection** by real `bind`, not `connect` |
| `lib/treekill.js` | graceful `POST /api/shutdown`, then the whole process **tree** |
| `lib/releases.js` | versioned payloads + a `current.json` pointer → update and **rollback** |
| `lib/store.js` | the Stage 2 `work_tasks` contract over append-only JSONL |
| `lib/paths.js` | every path, with no development checkout anywhere |
| `workspace-service.js` | **the ONE service**: loopback-only, Stage 2 endpoints, Host allowlist, per-start shutdown token |
| `vintctl.js` | the runtime controller: `provision-node`, `install-release`, `activate`, `rollback`, `start`, `stop`, `status`, `doctor`, `uninstall` |
| `test/clean-room-verify.js` | the recorded end-to-end run — 42 checks |
| `shell/lib.rs`, `shell/tauri.conf.json`, `shell/installer-hooks.nsh` | the rewritten Tauri shell, resource wiring, and NSIS install/uninstall hooks |

Ready to apply to the sibling repo: `docs/3T2PGT4/vintinuum-desktop-stage3.patch`
(16 files, +2125/−374).

## 4. Proof — two recorded runs

### 4a. The real built installer, installed and removed on a Windows host

`npx tauri build` on the host produced **two signed-shape bundles, exit 0**:

```
Vintinuum_0.3.0_x64-setup.exe   1.08 MiB   (NSIS)
Vintinuum_0.3.0_x64_en-US.msi   1.56 MiB   (MSI)
```

The NSIS installer was then **actually installed, started, stopped and
uninstalled** on that host. Full log: `docs/3T2PGT4/windows-installer-cycle.md`.

| Step | Observed |
|---|---|
| install | `installer exit: 0`; `$INSTDIR` = `%LOCALAPPDATA%\Vintinuum` → `Vintinuum.exe`, `uninstall.exe`, `runtime\` |
| **no dev checkout** | the shipped payload is present in the installer: `runtime\{vintctl.js, workspace-service.js, NODE-PIN.json, release.json, provision-node.ps1, provision-node.sh, lib\{paths,portpick,releases,store,treekill}.js}` |
| pinned runtime | provisioned from the *installed* `NODE-PIN.json`, SHA256-verified, `node.exe` present |
| start | `install-release 0.3.0` → `activate` → `start` → **`pid 141608, port 8791`** |
| serving | `GET http://127.0.0.1:8791/api/health → 200` `{"ok":true,"service":"vintinuum-workspace","version":"0.3.0",…}` |
| shared contract | `POST /api/work/tasks → 201`, task `48ef0d8e-cd58-4384-839f-01ebd81cece1` |
| stop | `method=POST /api/shutdown graceful=true waited_ms=104 port_released=true`; `pid still alive: False` |
| uninstall | `uninstaller exit: 0`; program dir gone, `runtime`/`releases`/`state` gone, registry entry gone, port released |
| **data retained** | `USER WORK QUEUE KEPT: True` — and the task enqueued before the uninstall **is still in it** |

### 4b. The 42-check clean-room harness

`node desktop-runtime/test/clean-room-verify.js` runs the installed product in a
**pristine data root** and asserts on what it *observes*. Full Windows
transcript: `docs/3T2PGT4/windows-cleanroom-transcript.md`.

**Windows 11 Pro (26100), real host, 2026-12-09T12:26:47Z — 42/42 passed, exit 0.**
**Linux x64 — 42/42 passed.**

Against the card's acceptance, item by item:

| Acceptance | Observed |
|---|---|
| install succeeds with **NO dev checkout** | `scanned 12 shipped files, 0 hardcoded /home/<user> or C:\Users\<user> paths`; the service starts with `PATH` stripped to the OS directories only, and reports `node_source=pinned` |
| service starts on a **conflict-free port** | `asked 8794, bound 8800, conflicts=[8794:EADDRINUSE, 8791:EADDRINUSE, … 8799:EADDRINUSE]` → `GET http://127.0.0.1:8800/api/health → 200` |
| **stop works** | `method=POST /api/shutdown graceful=true waited=111ms`; `pid 135144 alive: false`; `127.0.0.1:8800 bindable again` |
| an **upgrade applies** | `activate 0.4.0` records `previous=0.3.0`; `/api/health → version 0.4.0`; the task created before the upgrade still round-trips |
| **rollback works** | `current=0.3.0 rolled_back_from=0.4.0`; service restarts on `v0.3.0`; the work queue survived — same task id, still `done` |
| **uninstall removes it** | `removed=["C:\vint-stage3\room\data-root"] could_not_remove=[]`; process gone; port free; `nothing is left behind under the data root → clean` |

Also proven, because they are the properties that make the above trustworthy:
the pinned runtime executes and reports `v22.22.0`; a **wrong** SHA256 is
refused and nothing is extracted; `"done"` without a check is still refused
locally; a foreign `Host` header gets 403; a bad shutdown token gets 403.

## 5. Five Windows-only bugs the host runs caught

Linux passed 42/42 while Windows failed 16, then 3, then 0 — and then running
the **real installer** found two more that no harness on either platform could
have seen. Every one of these would have shipped had the proof been Linux-only,
or had it stopped at "the harness passes":

1. **`provision-node.ps1` would not parse at all.** Windows PowerShell 5.1
   decodes a `.ps1` with no BOM as the system ANSI code page, so a single
   multi-byte UTF-8 character *in a comment* (an em dash, line 53) corrupted the
   decode and the script died with `The string is missing the terminator` — an
   error that points at line 76 and at quoting, neither of which was the cause.
   Fixed by keeping the file ASCII-only **and** shipping it with a UTF-8 BOM.
2. **The service died the instant `vintctl` exited.** `spawn(…, {detached:
   process.platform !== 'win32'})` left the child tied to its parent on Windows,
   so `start` reported a healthy pid and port, and every request a second later
   got `ECONNREFUSED`. On Windows `detached: true` is what lets a child outlive
   its parent; it is now `true` on every platform (on POSIX it also gives the
   child its own process group, which is what makes the tree-kill work).
3. **`uninstall --purge` left the runtime behind and reported success.**
   `vintctl` was being executed *by* the provisioned `node.exe` inside the very
   directory it had to delete, and Windows refuses to unlink a running image.
   Staging a temp copy and *waiting* on it does not help either — the waiting
   parent is itself the process holding the lock. So the contract is now
   explicit rather than clever: vintctl stages the copy, prints the exact
   command to run, and exits **10**; the caller re-runs it, by which point
   nothing is locked. POSIX hides this completely (it unlinks running binaries
   happily). The NSIS uninstall hook sidesteps the second step entirely by
   copying `node.exe` to `$TEMP` before invoking vintctl, so a real uninstall is
   one step.
4. **The installer's directory *was* the runtime's data root.** With
   `installMode: currentUser`, Tauri's `$INSTDIR` is
   `%LOCALAPPDATA%\<productName>` — measured from the registry the installer
   writes: `InstallLocation : C:\Users\VINTA\AppData\Local\Vintinuum`. That is
   exactly what `lib/paths.js` used as the data root. Program files and user
   data in one tree means the uninstaller's `RMDir /r $INSTDIR` destroys the
   work queue, and `vintctl uninstall --purge` deletes the installed program.
   Worse, the Rust shell was *already* using Tauri's `app_local_data_dir()`
   (`%LOCALAPPDATA%\com.vintaclectic.vintinuum`), so Rust and Node were
   resolving **different** data roots and neither noticed. Both now use the
   identifier dir, which is a sibling of `$INSTDIR`, never `$INSTDIR`.
5. **Resources flatten to `$INSTDIR\runtime`, not `$INSTDIR\resources\runtime`,
   and the binary shipped as `vintinuum-desktop.exe`.** The first is harmless
   (Tauri's `resource_dir()` returns the exe's own directory on Windows, so the
   Rust side agreed) but it made the first draft of the fresh-VM runbook point
   at a path that does not exist. The second is fixed with
   `mainBinaryName: "Vintinuum"`; the installed binary is now `Vintinuum.exe`.

## 6. What is NOT done, stated plainly

- **The acceptance says "fresh Windows VM"; this run was a clean room on a real
  Windows 11 Pro host, not a pristine OS image.** Verified on that host:
  Hyper-V is *Enabled* but **no VM and no Windows ISO exist**, and Windows
  Sandbox (`Containers-DisposableClientVM`) is **Disabled** — enabling it needs
  a feature install plus a reboot, which would kill every running council seat,
  so I did not do it unilaterally. What the clean room does prove is the
  property the VM exists to test: a pristine data root, a payload staged outside
  the checkout, a `PATH` with no Node and no repo on it, and a scan showing no
  developer path in any shipped file. What it cannot prove is the absence of
  some *other* machine-wide prerequisite this host happens to satisfy. The one
  real candidate is **WebView2**, which the Tauri shell needs and which this
  host has (158.0.4370.61); the NSIS bundle normally ships its bootstrapper, and
  that is the specific thing a true fresh-VM run should confirm.
  **To close it — the setup is already done.** I ran
  `Enable-WindowsOptionalFeature -Online -FeatureName
  Containers-DisposableClientVM -NoRestart` on this host; verified immediately
  after: `State : Enabled`, `RestartNeeded : True`. `-NoRestart` was deliberate
  so the reboot stays Vinta's call. **One reboot**, then
  `docs/3T2PGT4/fresh-vm-run.md` from Phase B — every path in it is now the one
  the real installer actually produces. Undo with
  `Disable-WindowsOptionalFeature -Online -FeatureName Containers-DisposableClientVM -NoRestart`.
- **The GUI window itself was never opened.** §4a drove the installed runtime
  headlessly; `Vintinuum.exe` was installed and removed but not launched, so the
  webview reaching the workspace UI is unobserved. That is step **C7** of the
  runbook and it is the same WebView2 question — worth doing in the sandbox,
  where a missing WebView2 can actually be observed, rather than on a host that
  already has it.
- **`src-tauri/Cargo.toml` can drop `reqwest` and `tokio`.** The shell no longer
  polls HTTP — vintctl does — so both are now unused dependencies that only
  inflate the binary. Left in deliberately: changing them mid-verification would
  have invalidated the build the proof above rests on.
- **Icon quality** (report defect 5's "placeholder icons") is untouched. The
  icons build and bundle; whether they are *good* is a design question for
  helios-design, not a release-gate question, and it is the one item here that
  cannot fail a clean install.
- **Store submission** stays out of scope, exactly as the card says.
