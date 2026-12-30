mod capture;
mod coach;
mod gsi;

use std::path::PathBuf;
use std::sync::OnceLock;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

/// What went wrong while starting the listener, if anything.
struct Listener {
    error: OnceLock<String>,
    token: OnceLock<String>,
}

#[derive(Serialize)]
struct LiveStatus {
    /// Set when the app could not start listening for CS2.
    error: Option<String>,
    /// Where our CS2 config file is, if it has been added.
    config: Option<String>,
}

fn folder_note(app: &AppHandle) -> Option<PathBuf> {
    Some(app.path().app_config_dir().ok()?.join("cs2-folder.txt"))
}

/// The CS2 cfg folder: the one chosen last time, otherwise the one Steam knows about.
fn cfg_dir(app: &AppHandle) -> Option<PathBuf> {
    folder_note(app)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|saved| gsi::cfg_dir_in(saved.trim().as_ref()))
        .or_else(|| gsi::find_cfg_dir(&gsi::steam_roots()))
}

#[tauri::command]
fn live_status(app: AppHandle, listener: State<Listener>) -> LiveStatus {
    let config = cfg_dir(&app).map(|d| d.join(gsi::CONFIG_NAME)).filter(|p| p.is_file());
    LiveStatus {
        error: listener.error.get().cloned(),
        config: config.map(|p| p.display().to_string()),
    }
}

#[tauri::command]
fn connect_cs2(app: AppHandle, listener: State<Listener>, folder: Option<String>) -> Result<String, String> {
    let token = listener.token.get().ok_or("The app could not create its connection key. Restart it and try again.")?;
    let dir = match folder.as_deref().map(|f| f.trim().trim_matches('"')).filter(|f| !f.is_empty()) {
        Some(f) => {
            let dir = gsi::cfg_dir_in(f.as_ref()).ok_or("That folder does not contain CS2. Paste the folder named Counter-Strike Global Offensive.")?;
            if let Some(note) = folder_note(&app) {
                let _ = note.parent().map(std::fs::create_dir_all);
                let _ = std::fs::write(note, f);
            }
            dir
        }
        None => cfg_dir(&app).ok_or("NOT_FOUND")?,
    };
    let path = dir.join(gsi::CONFIG_NAME);
    std::fs::write(&path, gsi::config_text(token)).map_err(|e| format!("Could not write to the CS2 folder: {e}"))?;
    Ok(path.display().to_string())
}

#[tauri::command]
fn disconnect_cs2(app: AppHandle) -> Result<(), String> {
    match cfg_dir(&app).map(|d| d.join(gsi::CONFIG_NAME)) {
        Some(p) if p.is_file() => std::fs::remove_file(p).map_err(|e| format!("Could not remove the file: {e}")),
        _ => Ok(()),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(Listener { error: OnceLock::new(), token: OnceLock::new() })
        .manage(capture::Watcher::default())
        .invoke_handler(tauri::generate_handler![
            live_status, connect_cs2, disconnect_cs2,
            capture::watch_start, capture::watch_stop, capture::watch_mark, capture::last_seen,
            coach::has_key, coach::save_key, coach::forget_key, coach::ask
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            let listener = app.state::<Listener>();
            let started = app
                .path()
                .app_config_dir()
                .map_err(|e| e.to_string())
                .and_then(|dir| gsi::load_token(&dir))
                .and_then(|token| {
                    let _ = listener.token.set(token.clone());
                    gsi::listen(gsi::PORT, token, move |state| {
                        let _ = handle.emit("gsi", state);
                    })
                });
            if let Err(e) = started {
                let _ = listener.error.set(e);
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running CS2 Coach");
}
