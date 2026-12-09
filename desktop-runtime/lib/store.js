'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   store.js — the local work_tasks store, behind the SAME contract Stage 2
   defined (vintinuum-api/work-queue.js, task ADJ3HQK).

   WHY NOT SQLITE: the Stage 3 acceptance is "install succeeds with NO dev
   checkout". A sqlite3/better-sqlite3 dependency means a native module, which
   means node-gyp or a prebuilt per Node ABI, which means an `npm install` on
   the user's machine at install time — exactly the development-checkout
   dependence this card exists to remove. An append-only JSONL log needs
   nothing but the Node standard library, so the provisioned pinned runtime is
   genuinely sufficient on a machine that has never seen a compiler.

   Append-only also gives the Stage 2 guarantee for free: "failed attempts
   remain visible — updateTask never deletes a prior result". Every write is a
   new line; reading folds the log forward in order. Nothing is ever rewritten
   in place, so a crash mid-write can lose at most the last (incomplete) line,
   which the reader skips.

   The field names, the status set, the source set and the "done without a
   check is invalid" rule are copied from work-queue.js deliberately: this is
   ONE schema with two backends, not two schemas.
   ════════════════════════════════════════════════════════════════════════════ */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// ─── the shared contract (must match vintinuum-api/work-queue.js) ───────────
const VALID_STATUS = new Set(['queued', 'running', 'awaiting_decision', 'retryable_failure', 'blocked', 'done']);
const VALID_SOURCE = new Set(['web', 'extension', 'desktop', 'cli']);

class TaskStore {
  constructor(file) {
    this.file = file;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (!fs.existsSync(file)) fs.writeFileSync(file, '', 'utf8');
  }

  /** Fold the append-only log forward into the current task map. */
  _read() {
    const tasks = new Map();
    let raw = '';
    try { raw = fs.readFileSync(this.file, 'utf8'); } catch (_) { return tasks; }
    for (const line of raw.split('\n')) {
      const s = line.trim();
      if (!s) continue;
      let rec;
      try { rec = JSON.parse(s); } catch (_) { continue; } // torn last line: skip
      if (!rec || !rec.id) continue;
      if (rec._op === 'create') {
        tasks.set(rec.id, rec.task);
      } else if (rec._op === 'update') {
        const prev = tasks.get(rec.id);
        if (prev) tasks.set(rec.id, { ...prev, ...rec.patch });
      }
    }
    return tasks;
  }

  _append(rec) {
    fs.appendFileSync(this.file, JSON.stringify(rec) + '\n', 'utf8');
  }

  createTask({ workspace, source, kind, title, input, owner } = {}) {
    if (!source || !VALID_SOURCE.has(source)) {
      return { ok: false, error: `source must be one of: ${[...VALID_SOURCE].join(', ')}` };
    }
    if (!kind || typeof kind !== 'string') return { ok: false, error: 'kind required' };
    const now = Date.now();
    const task = {
      id: crypto.randomUUID(),
      workspace: workspace || 'default',
      source,
      kind,
      title: title || null,
      owner: owner || null,
      status: 'queued',
      input: input && typeof input === 'object' ? input : {},
      result: null,
      artifact_ref: null,
      attempts: 0,
      created_at: now,
      updated_at: now,
    };
    this._append({ _op: 'create', id: task.id, task });
    return { ok: true, task };
  }

  getTask(id) {
    if (!id) return { ok: false, error: 'id required' };
    const t = this._read().get(id);
    if (!t) return { ok: false, error: 'not found' };
    return { ok: true, task: t };
  }

  listTasks({ workspace, status, limit } = {}) {
    let tasks = [...this._read().values()];
    if (workspace) tasks = tasks.filter((t) => t.workspace === workspace);
    if (status) tasks = tasks.filter((t) => t.status === status);
    tasks.sort((a, b) => b.created_at - a.created_at);
    const lim = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    return { ok: true, tasks: tasks.slice(0, lim) };
  }

  updateTask(id, { status, result, artifact_ref, owner, bumpAttempt } = {}) {
    const cur = this._read().get(id);
    if (!cur) return { ok: false, error: 'not found' };

    const patch = {};
    if (status !== undefined) {
      if (!VALID_STATUS.has(status)) {
        return { ok: false, error: `status must be one of: ${[...VALID_STATUS].join(', ')}` };
      }
      if (status === 'done') {
        const r = result !== undefined ? result : cur.result;
        if (!r || !r.check) {
          return { ok: false, error: '"done" without a check is invalid — result.check is required (report §4)' };
        }
      }
      patch.status = status;
    }
    if (result !== undefined) patch.result = result;
    if (artifact_ref !== undefined) patch.artifact_ref = artifact_ref;
    if (owner !== undefined) patch.owner = owner;
    if (bumpAttempt) patch.attempts = (cur.attempts || 0) + 1;
    if (!Object.keys(patch).length) return { ok: false, error: 'nothing to update' };
    patch.updated_at = Date.now();

    this._append({ _op: 'update', id, patch });
    return { ok: true, task: { ...cur, ...patch } };
  }

  count() { return this._read().size; }
}

module.exports = { TaskStore, VALID_STATUS, VALID_SOURCE };
