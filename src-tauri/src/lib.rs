use font_kit::source::SystemSource;
use serde::Serialize;
use std::sync::Mutex;
use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::Emitter;

mod crdt;
mod watcher;

use crdt::CrdtManager;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirEntry {
    name: String,
    path: String,
    is_dir: bool,
    is_file: bool,
}

#[tauri::command]
fn list_dir(path: &str) -> Result<Vec<DirEntry>, String> {
    let dir = std::fs::read_dir(path).map_err(|e| e.to_string())?;
    let mut entries: Vec<DirEntry> = dir
        .filter_map(|entry| entry.ok())
        .filter_map(|entry| {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with('.') {
                return None;
            }
            let path_str = entry.path().to_string_lossy().to_string();
            let file_type = entry.file_type().ok()?;
            Some(DirEntry {
                name,
                path: path_str,
                is_dir: file_type.is_dir(),
                is_file: file_type.is_file(),
            })
        })
        .collect();
    entries.sort_by(|a, b| {
        if a.is_dir != b.is_dir {
            if a.is_dir {
                std::cmp::Ordering::Less
            } else {
                std::cmp::Ordering::Greater
            }
        } else {
            a.name.to_lowercase().cmp(&b.name.to_lowercase())
        }
    });
    Ok(entries)
}

#[tauri::command]
fn read_file(path: &str) -> Result<String, String> {
    std::fs::read_to_string(path).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_file(path: &str, content: &str) -> Result<(), String> {
    std::fs::write(path, content).map_err(|e| e.to_string())
}

#[tauri::command]
fn default_shell() -> String {
    #[cfg(target_os = "windows")]
    {
        std::env::var("COMSPEC").unwrap_or_else(|_| String::from("powershell.exe"))
    }

    #[cfg(not(target_os = "windows"))]
    {
        std::env::var("SHELL").unwrap_or_else(|_| String::from("/bin/bash"))
    }
}

#[derive(Serialize)]
struct FontEntry {
    family: String,
}

#[tauri::command]
fn list_fonts() -> Result<Vec<FontEntry>, String> {
    let source = SystemSource::new();
    let families = source.all_families().map_err(|e| e.to_string())?;
    let mut fonts: Vec<FontEntry> = families
        .into_iter()
        .map(|name| FontEntry { family: name })
        .collect();
    fonts.sort_by_key(|a| a.family.to_lowercase());
    fonts.dedup_by(|a, b| a.family == b.family);
    Ok(fonts)
}

#[tauri::command]
fn home_dir() -> Result<String, String> {
    dirs::home_dir()
        .map(|p| p.to_string_lossy().to_string())
        .ok_or_else(|| "Could not determine home directory".to_string())
}

#[tauri::command]
fn read_state_file(path: &str) -> Result<String, String> {
    std::fs::read_to_string(path).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_state_file(path: &str, content: &str) -> Result<(), String> {
    // Ensure parent directory exists
    if let Some(parent) = std::path::Path::new(path).parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(path, content).map_err(|e| e.to_string())
}

#[tauri::command]
async fn pick_folder(app: tauri::AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let folder = app.dialog().file().blocking_pick_folder();
    match folder {
        Some(path) => Ok(Some(path.to_string())),
        None => Ok(None),
    }
}

#[tauri::command]
async fn pick_file(app: tauri::AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let file = app
        .dialog()
        .file()
        .add_filter("Markdown", &["md"])
        .blocking_pick_file();
    match file {
        Some(path) => Ok(Some(path.to_string())),
        None => Ok(None),
    }
}

#[tauri::command]
fn crdt_load_file(
    state: tauri::State<'_, Mutex<CrdtManager>>,
    path: String,
    content: String,
) -> Result<Vec<u8>, String> {
    let mut mgr = state.lock().map_err(|e| e.to_string())?;
    mgr.load_file(&path, &content);
    Ok(vec![])
}

#[tauri::command]
fn crdt_get_content(
    state: tauri::State<'_, Mutex<CrdtManager>>,
    path: String,
) -> Result<String, String> {
    let mgr = state.lock().map_err(|e| e.to_string())?;
    mgr.get_content(&path)
        .ok_or_else(|| "Document not found".to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(Mutex::new(CrdtManager::new()))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_pty::init())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let file_menu = SubmenuBuilder::new(app, "File")
                .item(&MenuItemBuilder::with_id("open-workspace", "Open Workspace…").build(app)?)
                .item(&MenuItemBuilder::with_id("open-file", "Open File…").build(app)?)
                .separator()
                .item(&MenuItemBuilder::with_id("new-file", "New File").build(app)?)
                .item(&MenuItemBuilder::with_id("save", "Save").build(app)?)
                .separator()
                .item(&PredefinedMenuItem::close_window(app, None)?)
                .build()?;

            let edit_menu = SubmenuBuilder::new(app, "Edit")
                .item(&PredefinedMenuItem::undo(app, None)?)
                .item(&PredefinedMenuItem::redo(app, None)?)
                .separator()
                .item(&PredefinedMenuItem::cut(app, None)?)
                .item(&PredefinedMenuItem::copy(app, None)?)
                .item(&PredefinedMenuItem::paste(app, None)?)
                .separator()
                .item(&MenuItemBuilder::with_id("find", "Find…").build(app)?)
                .build()?;

            let view_menu = SubmenuBuilder::new(app, "View")
                .item(&MenuItemBuilder::with_id("toggle-tree", "Toggle File Tree").build(app)?)
                .item(&MenuItemBuilder::with_id("toggle-settings", "Settings…").build(app)?)
                .separator()
                .item(&MenuItemBuilder::with_id("cycle-theme", "Cycle Theme").build(app)?)
                .build()?;

            let menu = MenuBuilder::new(app)
                .item(&file_menu)
                .item(&edit_menu)
                .item(&view_menu)
                .build()?;

            app.set_menu(menu)?;

            Ok(())
        })
        .on_menu_event(|app, event| match event.id().as_ref() {
            "open-workspace" => {
                let _ = app.emit("menu-action", "open-workspace");
            }
            "open-file" => {
                let _ = app.emit("menu-action", "open-file");
            }
            "new-file" => {
                let _ = app.emit("menu-action", "new-file");
            }
            "save" => {
                let _ = app.emit("menu-action", "save");
            }
            "find" => {
                let _ = app.emit("menu-action", "find");
            }
            "toggle-tree" => {
                let _ = app.emit("menu-action", "toggle-tree");
            }
            "toggle-settings" => {
                let _ = app.emit("menu-action", "toggle-settings");
            }
            "cycle-theme" => {
                let _ = app.emit("menu-action", "cycle-theme");
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            list_dir,
            read_file,
            write_file,
            default_shell,
            list_fonts,
            home_dir,
            read_state_file,
            write_state_file,
            pick_folder,
            pick_file,
            watcher::watch_file,
            crdt_load_file,
            crdt_get_content
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
