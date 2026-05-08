use notify::RecursiveMode;
use notify_debouncer_full::{new_debouncer, DebouncedEvent};
use std::sync::mpsc;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

use crate::crdt::CrdtManager;

#[tauri::command]
pub async fn watch_file(app: AppHandle, path: String) -> Result<(), String> {
    let (tx, rx) = mpsc::channel();

    let mut debouncer = new_debouncer(
        Duration::from_millis(500),
        None,
        move |result: Result<Vec<DebouncedEvent>, Vec<notify::Error>>| {
            if let Ok(events) = result {
                for event in events {
                    let changed = event.event.paths.first().cloned().unwrap_or_default();
                    let _ = tx.send(changed);
                }
            }
        },
    )
    .map_err(|e| e.to_string())?;

    debouncer
        .watch(std::path::Path::new(&path), RecursiveMode::NonRecursive)
        .map_err(|e| e.to_string())?;

    // Spawn thread to forward events to frontend, loading into CRDT first
    let app_clone = app.clone();
    let path_clone = path.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let _debouncer = debouncer;
        while let Ok(changed_path) = rx.recv() {
            // Load new content into CRDT manager
            let mgr = app_clone.state::<Mutex<CrdtManager>>();
            if let Ok(mut mgr) = mgr.lock() {
                if let Ok(new_content) = std::fs::read_to_string(&changed_path) {
                    mgr.load_file(&changed_path.to_string_lossy(), &new_content);
                }
            }

            let _ = app_clone.emit(
                "file-changed",
                serde_json::json!({
                    "watched": path_clone,
                    "changed": changed_path.to_string_lossy(),
                }),
            );
        }
        // debouncer dropped here, stops watching
    });

    Ok(())
}
