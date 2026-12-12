//! Native shell for Crispy Eco. The UI is the same web app; this side only stores the
//! app's data as a JSON file in the user's Application Support folder and writes exports.

use std::fs;
use std::path::PathBuf;
use tauri::Manager;

const DATA_FILE: &str = "data.json";
/// Number of dated daily snapshots kept next to the data file.
const KEEP_SNAPSHOTS: usize = 14;

fn data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Write to a temporary file, then rename, so a crash never leaves a half-written file.
fn write_atomic(path: &PathBuf, contents: &str) -> Result<(), String> {
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, contents).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}

/// Returns the saved data, or None on first launch.
#[tauri::command]
fn load_data(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let path = data_dir(&app)?.join(DATA_FILE);
    match fs::read_to_string(&path) {
        Ok(s) => Ok(Some(s)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// Saves the data and keeps one snapshot per day (the last 14) in a "snapshots" folder.
#[tauri::command]
fn save_data(app: tauri::AppHandle, json: String, today: String) -> Result<(), String> {
    serde_json::from_str::<serde_json::Value>(&json).map_err(|e| format!("refusing to save invalid JSON: {e}"))?;
    let dir = data_dir(&app)?;
    write_atomic(&dir.join(DATA_FILE), &json)?;

    let snaps = dir.join("snapshots");
    fs::create_dir_all(&snaps).map_err(|e| e.to_string())?;
    // today is YYYY-MM-DD from the UI; only accept that shape so it can't escape the folder
    if today.len() == 10 && today.chars().all(|c| c.is_ascii_digit() || c == '-') {
        write_atomic(&snaps.join(format!("{today}.json")), &json)?;
        let mut files: Vec<_> = fs::read_dir(&snaps)
            .map_err(|e| e.to_string())?
            .filter_map(|e| e.ok())
            .map(|e| e.path())
            .filter(|p| p.extension().is_some_and(|x| x == "json"))
            .collect();
        files.sort();
        while files.len() > KEEP_SNAPSHOTS {
            let _ = fs::remove_file(files.remove(0));
        }
    }
    Ok(())
}

/// Writes an export to a path the user picked in the save dialog.
#[tauri::command]
fn write_export(path: String, contents: String) -> Result<(), String> {
    fs::write(PathBuf::from(path), contents).map_err(|e| e.to_string())
}

/// Opens the folder that holds the data file in Finder.
#[tauri::command]
fn data_folder(app: tauri::AppHandle) -> Result<String, String> {
    Ok(data_dir(&app)?.to_string_lossy().into_owned())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![load_data, save_data, write_export, data_folder])
        .run(tauri::generate_context!())
        .expect("error while running Crispy Eco");
}
