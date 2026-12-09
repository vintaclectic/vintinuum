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

## 4. Proof — the recorded clean-room run

`node desktop-runtime/test/clean-room-verify.js` runs the installed product in a
**pristine data root** and asserts on what it *observes*. Full Windows
transcript: `docs/3T2PGT4/windows-cleanroom-transcript.log`.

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

## 5. Three Windows-only bugs the host run caught

Linux passed 42/42 while Windows failed 16, then 3, then 0. Every one of these
would have shipped had the run been Linux-only — which is the whole argument for
the acceptance criterion being a real Windows box:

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
  **To close it:** `Enable-WindowsOptionalFeature -Online -FeatureName
  Containers-DisposableClientVM -NoRestart`, reboot at a time of Vinta's
  choosing, then run `docs/3T2PGT4/fresh-vm-run.md`.
- **Icon quality** (report defect 5's "placeholder icons") is untouched. The
  icons build and bundle; whether they are *good* is a design question for
  helios-design, not a release-gate question, and it is the one item here that
  cannot fail a clean install.
- **Store submission** stays out of scope, exactly as the card says.
