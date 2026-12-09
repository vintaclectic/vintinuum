```text

── 0. INSTALL — stage the shipped payload into a pristine root ───
PASS  payload staged outside the source checkout
        → C:\vint-stage3\room\program (source was C:\vint-stage3\payload)
PASS  NO development-checkout path baked into the shipped payload
        → scanned 12 shipped files, 0 hardcoded /home/<user> or C:\Users\<user> paths

── 1. PROVISION — fetch + SHA256-verify the pinned Node runtime ──
PASS  pinned Node 22.22.0 provisioned and sha256-verified
        → C:\vint-stage3\room\data-root\runtime\node-22.22.0\node-v22.22.0-win-x64\node.exe (sha256 c97fa376d2becdc8…)
PASS  provisioned runtime executes and reports the pinned version
        → C:\vint-stage3\room\data-root\runtime\node-22.22.0\node-v22.22.0-win-x64\node.exe --version → v22.22.0
PASS  a WRONG sha256 is refused and nothing is extracted (fails closed)
        → exit 1; reported SHA256 MISMATCH; exe present: false

── 2. RELEASE — install 0.3.0 and activate it ────────────────────
PASS  install-release 0.3.0
        → dir C:\vint-stage3\room\data-root\releases\0.3.0
PASS  activate 0.3.0
        → current=0.3.0 previous=null

── 3. START — one service, conflict-free port, stripped PATH ─────
PASS  service starts with PATH stripped of any node and any checkout
        → pid 141360 port 8792 v0.3.0 node_source=pinned
PASS  the runtime it started under is the PINNED one, not a host node
        → node=C:\vint-stage3\room\data-root\runtime\node-22.22.0\node-v22.22.0-win-x64\node.exe source=pinned
PASS  /api/health answers on the chosen port
        → GET http://127.0.0.1:8792/api/health → 200 {"service":"vintinuum-workspace","version":"0.3.0","pid":141360}
PASS  exactly ONE service is recorded as running
        → pid 141360 port 8792 tasks 0

── 4. PORT CONFLICT — occupy the preferred port and restart ──────
PASS  stop before the conflict test
        → method=POST /api/shutdown
PASS  preferred port 8792 is now occupied by a foreign listener
        → a test socket holds 127.0.0.1:8792
PASS  service DETECTS the conflict, moves to a free port, and reports it
        → asked 8792, bound 8794, conflicts=[{"port":8792,"code":"EADDRINUSE"},{"port":8791,"code":"EADDRINUSE"},{"port":8793,"code":"EADDRINUSE"}]
PASS  the moved service is actually serving on the new port
        → GET http://127.0.0.1:8794/api/health → 200

── 5. CONTRACT — the Stage 2 shared task/result schema, served locally 
PASS  POST /api/work/tasks enqueues and returns a task id
        → status 201 id d0e1a544-5cf1-49fe-afc1-4dd0a97301d2
PASS  GET /api/work/tasks/:id returns the SAME task
        → status 200, id matches: true
PASS  "done" WITHOUT a check is refused (report §4 rule enforced locally)
        → status 400 — "done" without a check is invalid — result.check is required (report §4)
PASS  a worker can COMPLETE it with a real check
        → status 200, attempts 1
PASS  the task appears in the shared LIST
        → 1 task(s) listed
PASS  a foreign Host header is refused (DNS-rebinding guard)
        → status 403
PASS  shutdown with a bad token is refused
        → status 403

── 6. STOP — clean shutdown, process gone, port released ─────────
PASS  stop reports success
        → method=POST /api/shutdown graceful=true waited=113ms
PASS  the service process is actually GONE (not orphaned)
        → pid 22888 alive: false
PASS  the port is RELEASED after stop
        → 127.0.0.1:8794 bindable again
PASS  status reports not-running after stop
        → service is not running

── 7. UPGRADE — install 0.4.0, activate, and serve the new version 
PASS  install-release 0.4.0
        → C:\vint-stage3\room\data-root\releases\0.4.0
PASS  activate 0.4.0 records 0.3.0 as the rollback target
        → current=0.4.0 previous=0.3.0
PASS  the upgraded service starts and reports v0.4.0
        → pid 140688 port 8791 version 0.4.0
PASS  /api/health on the upgraded service reports 0.4.0
        → version=0.4.0
PASS  the task created BEFORE the upgrade survived it (data outlives releases)
        → id round-trips after upgrade, status done

── 8. ROLLBACK — swap back to 0.3.0 and prove data is intact ─────
PASS  rollback returns to 0.3.0
        → current=0.3.0 rolled_back_from=0.4.0
PASS  the rolled-back service starts and reports v0.3.0
        → pid 149344 port 8791 version 0.3.0
PASS  the work queue SURVIVED the rollback (no data loss)
        → task d0e1a544-5cf1-49fe-afc1-4dd0a97301d2 still present and still done after upgrade→rollback
PASS  both releases remain installed so another roll is possible
        → installed=["0.3.0","0.4.0"] current=0.3.0

── 9. DOCTOR — the whole contract, self-checked ──────────────────
PASS  vintctl doctor passes every check
        → 9/9 — all green

── 10. UNINSTALL — remove everything, release the port, leave nothing 
PASS  uninstall DETECTS that it is running from inside the deletion target
        → exit 10 — this vintctl is running from C:\vint-stage3\room\data-root\runtime\node-22.22.0\node-v22.22.0-win-x64\node.exe, which is inside a directory it must delete; Windows will not unlink a running image
PASS  the relocated uninstall (run from temp, holding no lock) succeeds
        → relocated=true removed=["C:\\vint-stage3\\room\\data-root"] could_not_remove=[]
PASS  the service process is gone after uninstall
        → pid 149344 alive: false
PASS  the port is free after uninstall
        → 127.0.0.1:8791 bindable
PASS  the user data root is removed by --purge
        → C:\vint-stage3\room\data-root exists: false
PASS  nothing is left behind under the data root
        → clean

════════════════════════════════════════════════════════════════════
RESULT: 42/42 checks passed
platform: win32 x64 | finished 2026-12-09T12:36:46.294Z
════════════════════════════════════════════════════════════════════```
