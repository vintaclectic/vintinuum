# QJW9K28 — grant the relay path and resume safely

The current seat cannot do this grant: `/mnt/c` is mounted `9p ro`, and the
seat's filesystem-grant configuration is intentionally protected. Run the
following from a **normal WSL/Ubuntu terminal on the host**, not from a council
seat:

```bash
node /home/vinta/.claude/council-loop/bin/seat-sandbox.js grant QJW9K28 \
  --fs-extra /mnt/c/Users/Vinta/vintinuum-browser-relay
```

This grants only the relay directory for this task. Do not grant all of
`/mnt/c`, and do not use `--edit-sandbox` for this recovery.

Confirm the grant was recorded:

```bash
node /home/vinta/.claude/council-loop/bin/seat-sandbox.js show QJW9K28 \
  | grep -F /mnt/c/Users/Vinta/vintinuum-browser-relay
```

The command must print the exact relay path in `writable`. If it prints
nothing, the grant did not land; stop and correct the host command rather than
reopening the card.

Then reopen the card so a **fresh** seat receives the new sandbox grant:

```bash
node /home/vinta/.claude/council-loop/bin/vintask.js reopen QJW9K28
```

The next seat must first run a create/delete probe in the exact relay folder.
Only after that probe succeeds should it deploy the relay, API, and CLI as one
matched release and run the guarded-fill smoke checks. A running seat will not
gain a grant retroactively.

Current measured failure from seat-6:

```text
findmnt -T /mnt/c → 9p ro,nosuid,nodev,...
write probe → EROFS: read-only file system
hostop help → no filesystem grant/remount operation
```
