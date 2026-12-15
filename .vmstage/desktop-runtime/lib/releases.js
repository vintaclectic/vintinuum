'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   releases.js — UPDATE and ROLLBACK.

   STAGE 3 defect this fixes (3T2PGT4): the pre-Stage-3 app had no update path
   and no rollback path at all — no updater plugin, no versioned payload, no
   pointer. A bad build was terminal: the user's only recovery was to find and
   reinstall an older installer by hand.

   The model is the one that makes rollback cheap and atomic-enough on Windows,
   where you cannot replace a file another process has open:

     <data>/releases/<version>/      every version's payload, kept side by side
     <data>/current.json             the POINTER that says which one is live
     <data>/data/                    user data, deliberately OUTSIDE releases/

   An update installs a new payload directory and then moves the pointer. A
   rollback moves the pointer back. Neither touches <data>/data, so rolling back
   a bad release cannot cost a user their work queue — the single most important
   property here, and the reason data does not live inside the release dir.

   Because activation is one small-file write, an interrupted update leaves the
   OLD release live and a half-copied new directory that `verify()` will reject,
   rather than a half-replaced install that boots into nothing.
   ════════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const path = require('path');
const P = require('./paths');

/** Files a release payload must contain to be considered usable. */
const REQUIRED = ['workspace-service.js', 'vintctl.js', 'NODE-PIN.json', 'lib/paths.js', 'lib/store.js', 'lib/portpick.js', 'lib/treekill.js', 'lib/releases.js'];

function listReleases() {
  const dir = P.releasesDir();
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort(compareVersions);
}

/** Semver-ish ordering that does not need a dependency. */
function compareVersions(a, b) {
  const pa = String(a).split(/[.\-+]/).map((x) => (/^\d+$/.test(x) ? parseInt(x, 10) : x));
  const pb = String(b).split(/[.\-+]/).map((x) => (/^\d+$/.test(x) ? parseInt(x, 10) : x));
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i], y = pb[i];
    if (x === y) continue;
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (typeof x === 'number' && typeof y === 'number') return x - y;
    return String(x) < String(y) ? -1 : 1;
  }
  return 0;
}

/** Is this installed release complete enough to activate? */
function verify(version) {
  const dir = P.releaseDir(version);
  if (!fs.existsSync(dir)) return { ok: false, error: `release ${version} is not installed` };
  const missing = REQUIRED.filter((f) => !fs.existsSync(path.join(dir, f)));
  if (missing.length) return { ok: false, error: `release ${version} is incomplete, missing: ${missing.join(', ')}` };
  return { ok: true, dir };
}

function current() {
  try { return JSON.parse(fs.readFileSync(P.currentPointer(), 'utf8')); }
  catch (_) { return null; }
}

/** Recursive copy with no dependency; skips nothing, follows no symlinks. */
function copyTree(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dest, e.name);
    if (e.isDirectory()) copyTree(s, d);
    else if (e.isFile()) fs.copyFileSync(s, d);
  }
}

/**
 * Stage a payload as release <version>. Copies into a .partial dir first and
 * renames on success, so an interrupted copy never looks like a real release.
 */
function installRelease(version, fromDir) {
  if (!version) return { ok: false, error: 'version required' };
  if (!fs.existsSync(fromDir)) return { ok: false, error: `payload source not found: ${fromDir}` };
  P.ensureDirs();
  const final = P.releaseDir(version);
  const partial = final + '.partial';
  try {
    if (fs.existsSync(partial)) fs.rmSync(partial, { recursive: true, force: true });
    if (fs.existsSync(final)) fs.rmSync(final, { recursive: true, force: true });
    copyTree(fromDir, partial);
    fs.writeFileSync(path.join(partial, 'release.json'),
      JSON.stringify({ version, installed_at: Date.now(), from: fromDir }, null, 2));
    fs.renameSync(partial, final);
  } catch (err) {
    try { if (fs.existsSync(partial)) fs.rmSync(partial, { recursive: true, force: true }); } catch (_) {}
    return { ok: false, error: `install failed: ${(err && err.message) || err}` };
  }
  const v = verify(version);
  if (!v.ok) return v;
  return { ok: true, version, dir: final };
}

/** Move the pointer. Remembers what was live so rollback has a target. */
function activate(version) {
  const v = verify(version);
  if (!v.ok) return v;
  const prev = current();
  const previous = prev && prev.version && prev.version !== version ? prev.version : (prev ? prev.previous || null : null);
  const ptr = { version, previous, activated_at: Date.now() };
  fs.mkdirSync(path.dirname(P.currentPointer()), { recursive: true });
  fs.writeFileSync(P.currentPointer(), JSON.stringify(ptr, null, 2));
  return { ok: true, ...ptr, dir: v.dir };
}

/** Swap back to the previously-live release. */
function rollback() {
  const cur = current();
  if (!cur) return { ok: false, error: 'nothing is activated — nothing to roll back' };
  if (!cur.previous) return { ok: false, error: `no previous release recorded (current ${cur.version} is the only one activated so far)` };
  const target = cur.previous;
  const v = verify(target);
  if (!v.ok) return { ok: false, error: `cannot roll back: ${v.error}` };
  const ptr = { version: target, previous: cur.version, activated_at: Date.now(), rolled_back_from: cur.version };
  fs.writeFileSync(P.currentPointer(), JSON.stringify(ptr, null, 2));
  return { ok: true, ...ptr, dir: v.dir };
}

/** The payload dir of the live release (what vintctl should actually run). */
function activeDir() {
  const cur = current();
  if (!cur || !cur.version) return null;
  const v = verify(cur.version);
  return v.ok ? v.dir : null;
}

/**
 * Drop old releases, but NEVER the live one and NEVER the rollback target —
 * a prune that eats the rollback target silently removes the recovery path.
 */
function prune(keep = 3) {
  const cur = current();
  const protectedSet = new Set([cur && cur.version, cur && cur.previous].filter(Boolean));
  const all = listReleases();
  const removable = all.filter((v) => !protectedSet.has(v));
  const toRemove = removable.slice(0, Math.max(0, removable.length - Math.max(0, keep - protectedSet.size)));
  const removed = [];
  for (const v of toRemove) {
    try { fs.rmSync(P.releaseDir(v), { recursive: true, force: true }); removed.push(v); } catch (_) {}
  }
  return { ok: true, removed, kept: listReleases(), protected: [...protectedSet] };
}

module.exports = { listReleases, verify, current, installRelease, activate, rollback, activeDir, prune, compareVersions, copyTree, REQUIRED };
