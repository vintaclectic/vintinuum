# HJ87WDH — training-source freshness investigation

Checked on 2026-12-19 against the live `brain-srv` corpus and database.

## What was repaired

- Ran `node corpus/sources-extra.js --only kick_voice,voice_turns,durable_memory`.
- Rebuilt the union with `node corpus/compose.js`.
- The corpus rebuilt successfully at 123,823 records.
- `transcripts` is no longer stale; its newest record is from 2026-12-19.

## What remains stale

These are upstream-data gaps, not failed shard writes:

| source | newest qualifying database row | emitted records |
|---|---:|---:|
| `kick_voice` | 2026-08-26 | 98 |
| `voice_turns` | 2026-12-01 | 52 |
| `durable_memory` | 2026-10-20 | 216 |

The compose output still reports exactly those three lanes as stale. Re-running
the exporter cannot create newer examples because the live source tables have
no newer qualifying rows.

## Separate defect found

`corpus-export-daemon.js` logs `checkAutoExportTrigger error: db.prepare is not a function` every five minutes. The project DB module exports the sqlite connection as `db.db`; the daemon calls `prepare` on the wrapper object. This needs a code-fix task in the API worktree.

## Next action

Restore or verify the three upstream producers (Kick chat ingestion, voice
turn persistence, and durable-memory creation), then rerun `sources-extra.js`
and `compose.js`. Fix the daemon handle bug separately so auto-export errors
stop recurring.
