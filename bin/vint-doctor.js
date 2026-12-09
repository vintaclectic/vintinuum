#!/usr/bin/env node
/* ════════════════════════════════════════════════════════════════════════════
   vint-doctor.js — the CLI diagnostic for the shared task/result schema
   (ADJ3HQK — Vintinuum one-product, Stage 2)

   Executes 474UKDQ-vintinuum-report.md §4: "Proposed CLI commands such as
   `vint task add`, `vint task inspect` and `vint doctor` are product design,
   not claims that those exact commands already exist." This IS that `vint
   doctor` — the first real one, built against the real shared schema
   (vintinuum-api/work-queue.js), exercised end to end against the live brain.

   What it proves, in order, and nothing it doesn't:
     1. The brain is reachable (GET /api/oracle/health).
     2. A task can be ENQUEUED (POST /api/work/tasks) — the same call the
        browser extension's "Send to Work Queue" makes.
     3. The SAME task id can be FETCHED back (GET /api/work/tasks/:id) — the
        same call work.html makes, which is the page both the web and the
        desktop shell (which just navigates its webview into this brain) use
        to show the result.
     4. "Done" without a check is correctly REFUSED by the schema.
     5. A worker can COMPLETE it with a real result (PATCH), and the completed
        result reads back byte-identical.
     6. The task appears in the shared LIST (GET /api/work/tasks) — the same
        query work.html's "recent tasks" panel runs.
     7. With --restart, the live brain process is restarted (ssh + pm2, per
        the CBG5R37 lesson: GitHub main → auto-deploy → pm2 restart) and the
        SAME task id is re-fetched afterward — the reconnect/restart test the
        card's acceptance requires. Without --restart this step is SKIPPED and
        reported as such; it is never faked.

   Exit code 0 = every step passed. Exit code 1 = a step failed; the report
   says exactly which.
   ════════════════════════════════════════════════════════════════════════════ */
'use strict';

const https = require('https');
const http = require('http');
const { execSync } = require('child_process');

const API_BASE = (process.argv.find(a => a.startsWith('--api-base=')) || '').slice(11)
  || process.env.VINT_API_BASE || 'https://api.vintaclectic.com';
const DO_RESTART = process.argv.includes('--restart');
const SSH_TARGET = process.env.VINT_BRAIN_SSH || 'vinta@2.29.194.240';

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(API_BASE + path);
    const lib = url.protocol === 'https:' ? https : http;
    const payload = body != null ? JSON.stringify(body) : null;
    const req = lib.request(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
      timeout: 15000,
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        resolve({ status: res.statusCode, body: json, raw: data });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(new Error('timeout')); });
    if (payload) req.write(payload);
    req.end();
  });
}

const results = [];
function step(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
  return ok;
}

async function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function waitForHealth(maxMs) {
  const deadline = Date.now() + maxMs;
  while (Date.now() < deadline) {
    try {
      const r = await request('GET', '/api/oracle/health');
      if (r.status === 200) return true;
    } catch (_) {}
    await sleep(2000);
  }
  return false;
}

(async () => {
  console.log(`vint doctor — probing ${API_BASE}\n`);
  let allOk = true;

  // 1. Reachability
  let health;
  try { health = await request('GET', '/api/oracle/health'); } catch (e) { health = { status: 0, raw: e.message }; }
  allOk &= step('brain reachable', health.status === 200, `GET /api/oracle/health → ${health.status}`);
  if (!health.status || health.status !== 200) {
    console.log('\nCannot continue without a reachable brain.');
    process.exit(1);
  }

  // 2. Enqueue (same call the extension's capture makes)
  const create = await request('POST', '/api/work/tasks', {
    source: 'cli',
    kind: 'diagnostic_probe',
    title: 'vint doctor probe',
    input: { outcome: 'prove the shared task/result schema works end to end', acceptance: 'this script exits 0' },
  });
  allOk &= step('task enqueued', create.status === 200 && create.body && create.body.ok, `POST /api/work/tasks → ${create.status}`);
  if (!create.body || !create.body.ok) { report(allOk); process.exit(1); }
  const taskId = create.body.task.id;
  console.log(`  task id: ${taskId}`);

  // 3. Fetch it back (same call work.html makes — web AND desktop, since the
  //    desktop shell just navigates its own webview into this same brain)
  const fetched = await request('GET', `/api/work/tasks/${taskId}`);
  allOk &= step('same task id fetched back', fetched.status === 200 && fetched.body?.task?.id === taskId,
    `GET /api/work/tasks/${taskId.slice(0, 8)}… → id matches: ${fetched.body?.task?.id === taskId}`);

  // 4. "done" without a check must be refused
  const badDone = await request('PATCH', `/api/work/tasks/${taskId}`, { status: 'done' });
  allOk &= step('"done" without a check is refused', badDone.status === 400 && badDone.body?.ok === false,
    `PATCH status=done, no result → ${badDone.status} ${badDone.body?.error || ''}`);

  // 5. Complete it with a real result, then re-fetch and compare
  const resultPayload = {
    artifact: 'vint-doctor diagnostic artifact',
    check: 'vint-doctor.js end-to-end probe',
    observed: 'create → fetch → refuse-bad-done → complete → re-fetch → list, all consistent',
    model: 'n/a', provider: 'n/a', cost: 0, uncertainty: 'none', undo: 'DELETE FROM work_tasks WHERE id = ?',
  };
  const complete = await request('PATCH', `/api/work/tasks/${taskId}`, { status: 'done', result: resultPayload, artifact_ref: 'inline', bumpAttempt: true });
  allOk &= step('task completed with a result', complete.status === 200 && complete.body?.task?.status === 'done',
    `PATCH status=done + result → ${complete.status}`);

  const refetched = await request('GET', `/api/work/tasks/${taskId}`);
  const resultMatches = JSON.stringify(refetched.body?.task?.result) === JSON.stringify(resultPayload);
  allOk &= step('completed result reads back identical', resultMatches, resultMatches ? 'byte-identical' : 'MISMATCH');

  // 6. Appears in the shared list (same query work.html's recent-tasks panel runs)
  const list = await request('GET', '/api/work/tasks?limit=20');
  const inList = Array.isArray(list.body?.tasks) && list.body.tasks.some((t) => t.id === taskId);
  allOk &= step('task visible in the shared list', inList, `GET /api/work/tasks?limit=20 → ${list.body?.tasks?.length || 0} tasks, target present: ${inList}`);

  // 7. Reconnect/restart test
  if (DO_RESTART) {
    console.log(`\nRestarting the live brain (${SSH_TARGET}) and re-fetching task ${taskId}…`);
    try {
      execSync(
        `ssh -o BatchMode=yes -o ConnectTimeout=10 ${SSH_TARGET} "bash -lc 'export PATH=\\$HOME/.nvm/versions/node/v22.22.0/bin:\\$PATH; pm2 restart vintinuum-api --update-env'"`,
        { stdio: 'pipe', timeout: 30000 }
      );
      step('pm2 restart issued', true, `ssh ${SSH_TARGET} pm2 restart vintinuum-api --update-env`);
    } catch (e) {
      allOk = step('pm2 restart issued', false, e.message.split('\n')[0]) && allOk;
    }
    const up = await waitForHealth(60000);
    allOk &= step('brain came back healthy after restart', up, up ? 'health OK within 60s' : 'did not recover within 60s');
    if (up) {
      const postRestart = await request('GET', `/api/work/tasks/${taskId}`);
      const survived = postRestart.status === 200 && postRestart.body?.task?.id === taskId && postRestart.body?.task?.status === 'done';
      allOk &= step('same task survived the restart (reconnect test)', survived,
        `GET /api/work/tasks/${taskId.slice(0, 8)}… after restart → status=${postRestart.body?.task?.status}`);
    }
  } else {
    step('reconnect/restart test', null, 'SKIPPED — pass --restart to actually restart the live brain and prove persistence');
  }

  report(allOk);
  process.exit(allOk ? 0 : 1);
})().catch((e) => {
  console.error('vint doctor crashed:', e);
  process.exit(1);
});

function report(ok) {
  const passed = results.filter((r) => r.ok === true).length;
  const failed = results.filter((r) => r.ok === false).length;
  const skipped = results.filter((r) => r.ok === null).length;
  console.log(`\n${passed} passed, ${failed} failed, ${skipped} skipped — ${ok ? 'HEALTHY' : 'UNHEALTHY'}`);
}
