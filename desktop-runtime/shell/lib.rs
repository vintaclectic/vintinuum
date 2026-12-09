// ════════════════════════════════════════════════════════════════════════════
// Vintinuum Desktop — Tauri v2 backend entry.  STAGE 3 (task 3T2PGT4).
//
// WHAT CHANGED AND WHY (the one-product report, §1 desktop row + §8 row 4,
// listed five real defects in the pre-Stage-3 shell; all five were in THIS file):
//
//   1. "Node/API are not bundled"     — resolve_node() fell through to a bare
//      `node.exe` on PATH. On a machine with no Node, the app started, spawned
//      nothing, and sat on its splash for the full 90s health timeout.
//   2. "development checkout dependence" — resolve_server_js()'s last resort was
//      an absolute path inside the maintainer's own Linux home directory. On a
//      clean Windows box it resolved to nothing, so the app could never start.
//   3. "fixed port 8791"              — a hard constant with no probe at all,
//      so anything already holding 8791 was fatal and silent.
//   4. "untested Windows stop behavior" — the Windows branch of stop_brain() was
//      a bare child.kill(), which on Windows does NOT take the children with it.
//      Quitting orphaned the tree, and the orphans kept the port.
//   5. no update and no rollback path  — a bad build was terminal for the user.
//
// The fix moves the whole runtime lifecycle OUT of this file and into
// `vintctl.js` (shipped as an app resource), for one deliberate reason: Rust
// inside a GUI event loop is the hardest possible place to prove any of this,
// while a CLI can be driven headlessly on a clean Windows box and asserted on.
// So this file is now a thin, honest shell:
//
//   provision the pinned runtime → `vintctl start` → read the PORT IT CHOSE
//   → point the webview at it → `vintctl stop` on quit.
//
// It never assumes a port, never looks for a checkout, and never decides what
// "running" means — it reports what vintctl observed.
// ════════════════════════════════════════════════════════════════════════════

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager, WebviewWindow,
};

/// The port the service actually bound, plus how it got there. Filled in by
/// `vintctl start`; never guessed.
#[derive(Default, Clone, serde::Serialize)]
struct ServiceInfo {
    port: Option<u16>,
    pid: Option<u32>,
    version: Option<String>,
    node_source: Option<String>,
    moved_off_preferred: bool,
    preferred_port: Option<u16>,
    last_error: Option<String>,
}

struct Runtime {
    info: ServiceInfo,
    node: Option<PathBuf>,
    vintctl: Option<PathBuf>,
}
struct RuntimeState(Mutex<Runtime>);

// ─── where the shipped runtime payload and the pinned Node live ──────────────

/// The resource dir holds the payload the installer shipped:
///   <resources>/runtime/{vintctl.js, workspace-service.js, NODE-PIN.json, …}
fn payload_dir(app: &tauri::AppHandle) -> Option<PathBuf> {
    let dir = app.path().resource_dir().ok()?.join("runtime");
    if dir.join("vintctl.js").is_file() { Some(dir) } else { None }
}

fn read_pin(payload: &Path) -> Option<(String, String, String, String)> {
    let txt = std::fs::read_to_string(payload.join("NODE-PIN.json")).ok()?;
    let v: serde_json::Value = serde_json::from_str(&txt).ok()?;
    let version = v.get("version")?.as_str()?.to_string();
    let key = if cfg!(target_os = "windows") { "win-x64" } else { "linux-x64" };
    let art = v.get("artifacts")?.get(key)?;
    Some((
        version,
        art.get("url")?.as_str()?.to_string(),
        art.get("sha256")?.as_str()?.to_string(),
        art.get("exe_rel")?.as_str()?.to_string(),
    ))
}

fn data_root(app: &tauri::AppHandle) -> PathBuf {
    // Must agree with runtime/lib/paths.js. On Windows that is
    // %LOCALAPPDATA%\Vintinuum, which is exactly Tauri's app_local_data_dir.
    app.path()
        .app_local_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("Vintinuum"))
}

/// The provisioned pinned Node, provisioning it first if it is absent.
/// This is the step that makes a clean machine work: the user does not need a
/// Node install, and a Node they DO have cannot change what we run.
fn ensure_runtime(app: &tauri::AppHandle, payload: &Path) -> Result<PathBuf, String> {
    let (version, url, sha256, exe_rel) =
        read_pin(payload).ok_or_else(|| "NODE-PIN.json is missing or malformed".to_string())?;
    let dest = data_root(app).join("runtime").join(format!("node-{version}"));
    let exe = dest.join(exe_rel.replace('/', std::path::MAIN_SEPARATOR_STR));
    if exe.is_file() {
        return Ok(exe);
    }
    eprintln!("[vintinuum-desktop] provisioning pinned node {version} …");
    std::fs::create_dir_all(&dest).map_err(|e| e.to_string())?;

    #[cfg(target_os = "windows")]
    let out = Command::new("powershell.exe")
        .args([
            "-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
            payload.join("provision-node.ps1").to_string_lossy().as_ref(),
            "-Url", &url, "-Sha256", &sha256,
            "-Dest", dest.to_string_lossy().as_ref(),
            "-ExeRel", exe_rel.replace('/', "\\").as_str(),
        ])
        .output();

    #[cfg(not(target_os = "windows"))]
    let out = Command::new("bash")
        .args([
            payload.join("provision-node.sh").to_string_lossy().as_ref(),
            &url, &sha256, dest.to_string_lossy().as_ref(), &exe_rel,
        ])
        .output();

    match out {
        Ok(o) if exe.is_file() => {
            eprintln!("[vintinuum-desktop] pinned node ready at {}", exe.display());
            let _ = o;
            Ok(exe)
        }
        Ok(o) => Err(format!(
            "provisioning finished but {} is absent: {}",
            exe.display(),
            String::from_utf8_lossy(&o.stderr).trim()
        )),
        Err(e) => Err(format!("could not run the provisioner: {e}")),
    }
}

// ─── vintctl ────────────────────────────────────────────────────────────────

fn vintctl(node: &Path, vintctl_js: &Path, data: &Path, args: &[&str]) -> Result<serde_json::Value, String> {
    let out = Command::new(node)
        .arg(vintctl_js)
        .args(args)
        .arg("--json")
        .env("VINTINUUM_DATA_ROOT", data)
        .current_dir(vintctl_js.parent().unwrap_or(Path::new(".")))
        .output()
        .map_err(|e| format!("could not run vintctl: {e}"))?;
    let stdout = String::from_utf8_lossy(&out.stdout);
    serde_json::from_str::<serde_json::Value>(stdout.trim()).map_err(|_| {
        format!(
            "vintctl {:?} produced no JSON (exit {:?}): {}",
            args,
            out.status.code(),
            String::from_utf8_lossy(&out.stderr).trim()
        )
    })
}

/// Make sure a release is installed and active, then start the ONE service and
/// return the port it chose. Idempotent: `start` reports an already-running
/// service rather than starting a second one.
fn start_service(app: &tauri::AppHandle) -> Result<ServiceInfo, String> {
    let payload = payload_dir(app)
        .ok_or_else(|| "the shipped runtime payload is missing from app resources".to_string())?;
    let node = ensure_runtime(app, &payload)?;
    let vintctl_js = payload.join("vintctl.js");
    let data = data_root(app);

    // First run (or a fresh install) has no active release yet: stage this
    // build's payload as a release and activate it, so update/rollback has a
    // pointer to move from the very first launch.
    let version = env!("CARGO_PKG_VERSION");
    let releases = vintctl(&node, &vintctl_js, &data, &["releases"])?;
    let current = releases.get("current").and_then(|v| v.as_str()).unwrap_or("");
    if current != version {
        let _ = vintctl(&node, &vintctl_js, &data,
            &["install-release", "--version", version, "--from", payload.to_string_lossy().as_ref()])?;
        let _ = vintctl(&node, &vintctl_js, &data, &["activate", "--version", version])?;
    }

    let started = vintctl(&node, &vintctl_js, &data, &["start"])?;
    if started.get("ok").and_then(|v| v.as_bool()) != Some(true) {
        return Err(started.get("error").and_then(|v| v.as_str()).unwrap_or("start failed").to_string());
    }
    let info = ServiceInfo {
        port: started.get("port").and_then(|v| v.as_u64()).map(|n| n as u16),
        pid: started.get("pid").and_then(|v| v.as_u64()).map(|n| n as u32),
        version: started.get("version").and_then(|v| v.as_str()).map(String::from),
        node_source: started.get("node_source").and_then(|v| v.as_str()).map(String::from),
        moved_off_preferred: started.get("moved_off_preferred").and_then(|v| v.as_bool()).unwrap_or(false),
        preferred_port: started.get("preferred_port").and_then(|v| v.as_u64()).map(|n| n as u16),
        last_error: None,
    };
    if info.moved_off_preferred {
        // Not a failure — but the user deserves to know the port moved, which
        // the old fixed-port build could never tell them.
        eprintln!(
            "[vintinuum-desktop] port {} was busy — the service is on {}",
            info.preferred_port.unwrap_or(0),
            info.port.unwrap_or(0)
        );
    }
    Ok(info)
}

/// Stop the service for real: vintctl asks it to flush, then kills the whole
/// process TREE. This is the fix for defect (4) — nothing is left orphaned and
/// the port is released.
fn stop_service(app: &tauri::AppHandle) {
    let state = app.state::<RuntimeState>();
    let (node, vintctl_js) = {
        let r = state.0.lock().unwrap();
        (r.node.clone(), r.vintctl.clone())
    };
    if let (Some(node), Some(js)) = (node, vintctl_js) {
        match vintctl(&node, &js, &data_root(app), &["stop"]) {
            Ok(v) => eprintln!(
                "[vintinuum-desktop] stop: ok={} method={} port_released={}",
                v.get("ok").and_then(|x| x.as_bool()).unwrap_or(false),
                v.get("method").and_then(|x| x.as_str()).unwrap_or("?"),
                v.get("port_released").and_then(|x| x.as_bool()).unwrap_or(false)
            ),
            Err(e) => eprintln!("[vintinuum-desktop] stop failed: {e}"),
        }
    }
}

// ─── webview ────────────────────────────────────────────────────────────────

/// Point the webview at the port the service ACTUALLY bound. The old build
/// hardcoded the URL from a constant, so a moved port could never be reached.
fn navigate_to_service(window: &WebviewWindow, port: u16) {
    let url = format!("http://127.0.0.1:{port}/");
    eprintln!("[vintinuum-desktop] navigating webview to {url}");
    if let Ok(parsed) = url.parse() {
        let _ = window.navigate(parsed);
    }
}

fn show_start_error(window: &WebviewWindow, msg: &str) {
    let esc = msg.replace('\\', "\\\\").replace('\'', "\\'").replace('\n', " ");
    let _ = window.eval(&format!("window.__vintError && window.__vintError('{esc}');"));
    eprintln!("[vintinuum-desktop] START FAILED: {msg}");
}

// ─── tray ───────────────────────────────────────────────────────────────────

fn build_tray(app: &tauri::AppHandle) -> tauri::Result<()> {
    let open_i = MenuItem::with_id(app, "open", "Open", true, None::<&str>)?;
    let restart_i = MenuItem::with_id(app, "restart", "Restart Service", true, None::<&str>)?;
    let rollback_i = MenuItem::with_id(app, "rollback", "Roll Back Last Update", true, None::<&str>)?;
    let quit_i = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open_i, &restart_i, &rollback_i, &quit_i])?;

    TrayIconBuilder::with_id("vintinuum-tray")
        .icon(app.default_window_icon().unwrap().clone())
        .tooltip("Vintinuum")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => reveal(app),
            "restart" => {
                stop_service(app);
                launch(app.clone());
            }
            "rollback" => {
                // The user-facing half of defect (5): a bad update is one click
                // from undone, and the service comes back on the old release.
                let state = app.state::<RuntimeState>();
                let (node, js) = { let r = state.0.lock().unwrap(); (r.node.clone(), r.vintctl.clone()) };
                if let (Some(node), Some(js)) = (node, js) {
                    stop_service(app);
                    match vintctl(&node, &js, &data_root(app), &["rollback"]) {
                        Ok(v) => eprintln!("[vintinuum-desktop] rollback → {}", v),
                        Err(e) => eprintln!("[vintinuum-desktop] rollback failed: {e}"),
                    }
                    launch(app.clone());
                }
            }
            "quit" => {
                stop_service(app);
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                reveal(&tray.app_handle().clone());
            }
        })
        .build(app)?;
    Ok(())
}

fn reveal(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Provision + start on a worker thread so the splash stays responsive, then
/// navigate. Everything that can fail reports WHY onto the splash instead of
/// leaving the user at a spinner, which is what the old 90s timeout did.
fn launch(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        let result = start_service(&app);
        let window = app.get_webview_window("main");
        match result {
            Ok(info) => {
                if let Some(port) = info.port {
                    {
                        let state = app.state::<RuntimeState>();
                        let mut r = state.0.lock().unwrap();
                        r.info = info.clone();
                    }
                    if let Some(w) = &window {
                        navigate_to_service(w, port);
                    }
                } else if let Some(w) = &window {
                    show_start_error(w, "the service started but reported no port");
                }
            }
            Err(e) => {
                {
                    let state = app.state::<RuntimeState>();
                    let mut r = state.0.lock().unwrap();
                    r.info.last_error = Some(e.clone());
                }
                if let Some(w) = &window {
                    show_start_error(w, &e);
                }
            }
        }
    });
}

// ─── commands ───────────────────────────────────────────────────────────────

#[tauri::command]
fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

/// The splash and any diagnostics page can ask what actually happened.
#[tauri::command]
fn service_info(state: tauri::State<RuntimeState>) -> ServiceInfo {
    state.0.lock().unwrap().info.clone()
}

// ─── entry ──────────────────────────────────────────────────────────────────

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let handle = app.handle().clone();

            // Remember the node + vintctl we will use, so the tray and the
            // shutdown hook can reach them without re-deriving anything.
            let payload = payload_dir(&handle);
            let node = payload.as_ref().and_then(|p| ensure_runtime(&handle, p).ok());
            app.manage(RuntimeState(Mutex::new(Runtime {
                info: ServiceInfo::default(),
                node,
                vintctl: payload.as_ref().map(|p| p.join("vintctl.js")),
            })));

            build_tray(&handle)?;
            launch(handle);
            Ok(())
        })
        // Closing the window hides to tray; the service keeps running. Only
        // Quit stops it — unchanged behaviour, now with a stop that works.
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![app_version, service_info])
        .build(tauri::generate_context!())
        .expect("error while building Vintinuum desktop")
        .run(|app, event| {
            if let tauri::RunEvent::ExitRequested { .. } = event {
                stop_service(app);
            }
        });
}
