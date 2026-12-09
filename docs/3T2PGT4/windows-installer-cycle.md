```text
# Stage 3 (3T2PGT4) — recorded run of the REAL built NSIS installer
# Host: Windows 11 Pro (26100), per-user install, 2026-12-09T12:41:54Z
# Installer: Vintinuum_0.3.0_x64-setup.exe (1.08 MiB), built by 'npx tauri build' (EXIT=0)

=== D. the service the INSTALLER produced is serving ===
  GET /api/health -> 200
{"ok":true,"service":"vintinuum-workspace","version":"0.3.0","port":8791,"pid":141608,"uptime_ms":126802,"preferred_port":8791,"port_conflicts":[],"tasks":0}
=== E. enqueue a task so we can prove uninstall KEEPS user data ===
  POST /api/work/tasks -> 201
  task id: 48ef0d8e-cd58-4384-839f-01ebd81cece1
=== F. STOP ===
{
  "ok": true,
  "command": "stop",
  "pid": 141608,
  "port": 8791,
  "method": "POST /api/shutdown",
  "graceful": true,
  "waited_ms": 104,
  "port_released": true
}

  pid still alive: False
=== G. UNINSTALL via the real uninstaller ===
  uninstaller exit: 0
  program dir gone       : True
  data/runtime gone      : True
  data/releases gone     : True
  data/state gone        : True
  USER WORK QUEUE KEPT   : True
  the enqueued task is still in it: True
  registry entry gone    : True
  port released          : True
=== A. PRE-STATE (bare) ===
  install dir exists: False
  data dir exists   : False
=== B. INSTALL (silent, per-user, no dev checkout on this path) ===
  installer exit: 0
  install dir exists: True
  binary name       : uninstall.exe, Vintinuum.exe
  INSTALL DIR AND DATA DIR ARE DISTINCT: True
  shipped runtime payload:
    \runtime\NODE-PIN.json
    \runtime\provision-node.ps1
    \runtime\provision-node.sh
    \runtime\release.json
    \runtime\vintctl.js
    \runtime\workspace-service.js
    \runtime\lib\paths.js
    \runtime\lib\portpick.js
    \runtime\lib\releases.js
    \runtime\lib\store.js
    \runtime\lib\treekill.js
=== C. START through the INSTALLED runtime (provisions pinned node) ===
    [provision-node] downloading https://nodejs.org/dist/v22.22.0/node-v22.22.0-win-x64.zip
    [provision-node] verifying sha256
    [provision-node] sha256 OK (c97fa376d2becdc8863fcd3ca2dd9a83a9f3468ee7ccf7a6d076ec66a645c77a)
    [provision-node] extracting to C:\Users\VINTA\AppData\Local\com.vintaclectic.vintinuum\runtime\node-22.22.0
```
