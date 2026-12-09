'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   paths.js — every path the installed Vintinuum desktop runtime uses.

   STAGE 3 PRIME RULE (3T2PGT4): there is NO development checkout in here.
   The pre-Stage-3 shell's resolve_server_js() fell back to an absolute path
   under the maintainer's own Linux home directory (see the sibling repo at
   src-tauri/src/lib.rs) — on a clean Windows box that resolved to nothing and
   the app could never start. Nothing in this runtime may reference a repo, a
   developer's home directory, or any path outside these two roots:

   NOTE: this file is scanned by `vintctl doctor` and by the clean-room verifier
   for literal developer paths, so even a COMMENT may not quote one. That is on
   purpose: the only way a dev path cannot ship is if it is never written down.

     INSTALL ROOT  — wherever the installer put the payload. Derived from
                     __dirname, never hardcoded, so the same code works from
                     Program Files, from %LOCALAPPDATA%\Programs, from a
                     release dir, or from a test sandbox.
     DATA ROOT     — per-user writable state. %LOCALAPPDATA%\Vintinuum on
                     Windows, $XDG_DATA_HOME/vintinuum (or ~/.local/share)
                     elsewhere. Overridable with VINTINUUM_DATA_ROOT, which is
                     what the clean-room verifier uses to get a pristine root
                     without touching the real user's data.

   Data lives OUTSIDE the release dirs on purpose: an upgrade or a rollback
   swaps which release is active and never moves, rewrites or deletes the work
   queue, so rolling back cannot lose a user's tasks.
   ════════════════════════════════════════════════════════════════════════════ */

const path = require('path');
const os = require('os');
const fs = require('fs');

function dataRoot() {
  if (process.env.VINTINUUM_DATA_ROOT) return path.resolve(process.env.VINTINUUM_DATA_ROOT);
  if (process.platform === 'win32') {
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    // The bundle IDENTIFIER, not the product name. MEASURED 2026-12-09 by
    // actually running the built NSIS installer: Tauri's currentUser install
    // mode puts the program in %LOCALAPPDATA%\<productName>, i.e. exactly
    // %LOCALAPPDATA%\Vintinuum. Using that as the data root too would mean
    // (a) the NSIS uninstaller's RMDir /r $INSTDIR wipes the user's work queue
    // and (b) `vintctl uninstall --purge` deletes the installed program. The
    // identifier dir is a sibling, never the install dir, and it is also what
    // Tauri's own app_local_data_dir() returns — so the Rust shell and this
    // module resolve the SAME path instead of quietly disagreeing (they did).
    return path.join(local, 'com.vintaclectic.vintinuum');
  }
  const xdg = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  return path.join(xdg, 'vintinuum');
}

// The payload this process was launched from (…/releases/<v>/ or a dev dir).
function installRoot() {
  return path.resolve(__dirname, '..');
}

const P = {
  dataRoot,
  installRoot,
  // provisioned pinned runtimes: <data>/runtime/node-<version>/…
  runtimeDir: () => path.join(dataRoot(), 'runtime'),
  nodeDir: (version) => path.join(dataRoot(), 'runtime', `node-${version}`),
  // versioned payloads + the pointer that says which one is live
  releasesDir: () => path.join(dataRoot(), 'releases'),
  releaseDir: (version) => path.join(dataRoot(), 'releases', version),
  currentPointer: () => path.join(dataRoot(), 'current.json'),
  // service lifecycle state
  stateDir: () => path.join(dataRoot(), 'state'),
  serviceState: () => path.join(dataRoot(), 'state', 'service.json'),
  serviceLog: () => path.join(dataRoot(), 'state', 'service.log'),
  // user data — deliberately outside releases/ so rollback never loses it
  dataDir: () => path.join(dataRoot(), 'data'),
  tasksStore: () => path.join(dataRoot(), 'data', 'work_tasks.jsonl'),
  nodePin: () => path.join(installRoot(), 'NODE-PIN.json'),
};

function ensureDirs() {
  for (const d of [P.dataRoot(), P.runtimeDir(), P.releasesDir(), P.stateDir(), P.dataDir()]) {
    fs.mkdirSync(d, { recursive: true });
  }
}

module.exports = { ...P, ensureDirs };
