; ════════════════════════════════════════════════════════════════════════════
;  installer-hooks.nsh — Vintinuum Desktop, Stage 3 (task 3T2PGT4)
;
;  EVERY PATH BELOW USES THE BUNDLE IDENTIFIER, NOT THE PRODUCT NAME, AND MUST
;  KEEP DOING SO. MEASURED 2026-12-09 by running the built installer: with
;  installMode currentUser, $INSTDIR *is* %LOCALAPPDATA%\Vintinuum. If the data
;  root were also %LOCALAPPDATA%\Vintinuum then this uninstaller would delete
;  the user's work queue, and `vintctl uninstall --purge` would delete the
;  installed program. %LOCALAPPDATA%\com.vintaclectic.vintinuum is a sibling of
;  $INSTDIR, and is also what Tauri's app_local_data_dir() returns, so the Rust
;  shell, vintctl and this file all agree on one location.
;
;  Tauri's NSIS template calls these macros at the four points that matter.
;  Stage 3 needs exactly two things from the installer that the stock template
;  does not do:
;
;    ON INSTALL/UPGRADE — stop whatever is already running BEFORE we replace
;      files. Without this, an upgrade over a live service hits locked files on
;      Windows and the install either fails or leaves a half-replaced app, and
;      the old service keeps the port so the new one looks broken.
;
;    ON UNINSTALL — stop the service and remove the per-user runtime. The stock
;      uninstaller only removes what it installed, so the provisioned Node, the
;      staged releases and the service state would all survive an uninstall and
;      the "uninstall removes it" acceptance would be false.
;
;  USER DATA IS DELIBERATELY KEPT on uninstall. `vintctl uninstall` without
;  --purge removes the runtime, the releases and the state but leaves
;  <data>/data alone, so reinstalling does not lose a user's work queue.
;  Purging is an explicit, separate act the user has to ask for.
;
;  Everything here routes through vintctl so the installer and the app agree on
;  what "stop" means, instead of the installer inventing a second answer.
; ════════════════════════════════════════════════════════════════════════════

!macro NSIS_HOOK_PREINSTALL
  DetailPrint "Stopping any running Vintinuum service before installing..."
  ; $LOCALAPPDATA\Vintinuum is the data root runtime/lib/paths.js derives.
  ; A previous install's vintctl is the only thing that knows the live pid and
  ; the shutdown token, so ask it rather than guessing at process names.
  nsExec::ExecToLog 'powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$$ErrorActionPreference=\"SilentlyContinue\"; $$pin = Get-ChildItem \"$LOCALAPPDATA\com.vintaclectic.vintinuum\runtime\" -Directory -ErrorAction SilentlyContinue | Select-Object -First 1; if ($$pin) { $$node = Get-ChildItem $$pin.FullName -Recurse -Filter node.exe -ErrorAction SilentlyContinue | Select-Object -First 1; $$ctl = Get-ChildItem \"$LOCALAPPDATA\com.vintaclectic.vintinuum\releases\" -Recurse -Filter vintctl.js -ErrorAction SilentlyContinue | Select-Object -First 1; if ($$node -and $$ctl) { & $$node.FullName $$ctl.FullName stop --json } }"'
  Pop $0
  DetailPrint "pre-install stop returned: $0"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  DetailPrint "Vintinuum installed. The pinned Node runtime is provisioned and SHA256-verified on first launch."
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  DetailPrint "Stopping the Vintinuum service and removing its runtime..."
  ; No --purge: the runtime, releases and state go; the user's work queue stays.
  ;
  ; CRITICAL (measured on Windows 11, 2026-12-09): node.exe and vintctl.js are
  ; COPIED TO $TEMP and run from there. Running them in place would mean the
  ; uninstaller is executing from inside the very directory it has to delete,
  ; and Windows will not unlink a running image -- the runtime survives the
  ; uninstall and the installer reports success anyway. Copying first is what
  ; makes a one-step uninstall actually remove everything.
  nsExec::ExecToLog 'powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$$ErrorActionPreference=\"SilentlyContinue\"; $$pin = Get-ChildItem \"$LOCALAPPDATA\com.vintaclectic.vintinuum\runtime\" -Directory -ErrorAction SilentlyContinue | Select-Object -First 1; $$ctl = Get-ChildItem \"$LOCALAPPDATA\com.vintaclectic.vintinuum\releases\" -Recurse -Filter vintctl.js -ErrorAction SilentlyContinue | Select-Object -First 1; if ($$pin -and $$ctl) { $$node = Get-ChildItem $$pin.FullName -Recurse -Filter node.exe -ErrorAction SilentlyContinue | Select-Object -First 1; if ($$node) { $$t = Join-Path $$env:TEMP (\"vint-uninst-\" + [guid]::NewGuid().ToString(\"N\")); New-Item -ItemType Directory -Force -Path $$t | Out-Null; Copy-Item $$node.FullName (Join-Path $$t \"node.exe\") -Force; Copy-Item (Split-Path $$ctl.FullName -Parent) (Join-Path $$t \"payload\") -Recurse -Force; & (Join-Path $$t \"node.exe\") (Join-Path $$t \"payload\vintctl.js\") uninstall --relocated --json } }"'
  Pop $0
  DetailPrint "uninstall hook returned: $0"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Belt and braces: if vintctl could not run at all (a half-broken install),
  ; still take the runtime and releases with us so nothing is stranded. The
  ; data directory is NOT touched here either — same reason as above.
  RMDir /r "$LOCALAPPDATA\com.vintaclectic.vintinuum\runtime"
  RMDir /r "$LOCALAPPDATA\com.vintaclectic.vintinuum\releases"
  RMDir /r "$LOCALAPPDATA\com.vintaclectic.vintinuum\state"
  Delete "$LOCALAPPDATA\com.vintaclectic.vintinuum\current.json"
  DetailPrint "Vintinuum removed. Your work queue was kept at $LOCALAPPDATA\com.vintaclectic.vintinuum\data"
!macroend
