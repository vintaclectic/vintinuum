# QJW9K28 access recheck — 2026-12-13

Deployment remains blocked by the Windows relay directory's read-only mount.
The Codex invocation declares `--sandbox danger-full-access`, but the outer
Bubblewrap process still mounts `/` read-only and has no writable bind for the
Windows relay target. A model permission declaration does not change that mount.

## Observed checks

A Python `tempfile.mkstemp` create/delete probe returned:

- `/mnt/c/Users/Vinta/vintinuum-browser-relay`: `Errno 30 Read-only file system`.
- `/home/vinta/.claude/council-loop/bin`: create/delete succeeded.
- `/home/vinta/vintinuum-api`: create/delete succeeded.
- `/home/vinta/vintinuum/.git`: create/delete succeeded.

`findmnt -no TARGET,OPTIONS -T /mnt/c/Users/Vinta/vintinuum-browser-relay`
reported `/mnt/c ro,...`. `/proc` process arguments showed Bubblewrap's
`--ro-bind / /` and writable Linux binds, with no writable Windows relay bind.
`hostop.js help` grants only PM2 describe/list/restart and process inspect/locks;
there is no granted Windows install/restart operation. No production artifact
was changed, and no attempt was made to alter the running sandbox.

Installed `node ~/.claude/council-loop/bin/vintbrowse.js status` returned
connected true, relay/client version 1.0.0, pending 0 and failCount 0. There was
no audit-spool warning; this alone does not prove audit persistence.

In the preserved implementation checkout
`/home/vinta/.council-worktrees/Vintinuum-seat-1/QJW9K28-relay`:

- `node bin/verify-browser-relay-fill.js`: 13/13 passed.
- `node bin/verify-vintbrowse-origin.js`: 14/14 passed.
- `node bin/verify-kick-relay-outcome-QJW9K28.js`: 3/3 passed.

These are local checks, not production guarded-fill or Windows race proof.

## Narrow next host action

From the authorized host launcher, outside this running sandbox, add the missing
specific Windows bind for this task and start a fresh task session:

```bash
node /home/vinta/.claude/council-loop/bin/seat-sandbox.js grant QJW9K28 \
  --fs-extra /mnt/c/Users/Vinta/vintinuum-browser-relay
```

Existing Linux directories are writable in this session; no blanket drive grant
is needed. If future launches use Codex workspace-write instead of the observed
danger-full-access mode, also preserve their existing writable roots and include
this target in `COUNCIL_CODEX_ADD_DIRS`. The task grant changes the next sandbox,
not the running one. Verify the target with a create/delete probe in that new
session and check Windows restart access separately before rollout.

Then reconcile the existing API feature branch against current main, strengthen
the rollout's marker/version-only skip checks to compare installed artifacts,
and deploy the matching relay, API and CLI with backups. Verify production
synthetic fill/readback during both Kick scopes, agent-tab exclusion, no values
on Kick, wrong-origin and same/cross-origin stale-document rejection,
missing-selector and stale-capability refusal, authorization denial, audit
persistence and API health. Do not use real credentials for negative controls.

DECISION: leave the installed API/CLI unchanged while the required Windows relay
cannot be upgraded; coordinated deployment avoids a mixed capability rollout.
ALT: partially deploy Linux artifacts. UNDO: resume coordinated rollout after the
host supplies the narrow Windows bind. This run made no permission/config change.

Owner: helios-sec10, inherited OpenAI gpt-6-astra lane. Delegation savings were
not measured. No user-derived material was exported.
