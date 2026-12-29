use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformInfo {
    pub os: &'static str,
    pub version: &'static str,
    pub steamworks_enabled: bool,
    pub saves_dir: String,
}

fn sanitize_single_segment(raw: &str, fallback: &str) -> String {
    let cleaned: String = raw
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-' || *c == '.')
        .collect();
    if cleaned.is_empty() || cleaned.contains("..") {
        fallback.to_string()
    } else {
        cleaned
    }
}

fn resolve_subdir(app: &AppHandle, sub: &str) -> Result<PathBuf, String> {
    let mut dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))?;
    dir.push(sub);
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create {sub} dir: {e}"))?;
    Ok(dir)
}

fn atomic_write_string(path: &PathBuf, content: &str) -> Result<(), String> {
    let tmp_path = path.with_extension("tmp");
    fs::write(&tmp_path, content).map_err(|e| format!("Write tmp failed: {e}"))?;
    fs::rename(&tmp_path, path).map_err(|e| format!("Atomic rename failed: {e}"))?;
    Ok(())
}

#[tauri::command]
fn platform_info(app: AppHandle) -> Result<PlatformInfo, String> {
    let saves_dir = resolve_subdir(&app, "saves")?
        .to_string_lossy()
        .to_string();
    Ok(PlatformInfo {
        os: std::env::consts::OS,
        version: env!("CARGO_PKG_VERSION"),
        steamworks_enabled: cfg!(feature = "steamworks"),
        saves_dir,
    })
}

#[tauri::command]
fn platform_save_slot(
    app: AppHandle,
    slot_id: String,
    payload_json: String,
) -> Result<String, String> {
    let safe_slot = sanitize_single_segment(&slot_id, "slot_1");
    let mut path = resolve_subdir(&app, "saves")?;
    path.push(format!("{safe_slot}.json"));
    atomic_write_string(&path, &payload_json)?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn platform_load_slot(app: AppHandle, slot_id: String) -> Result<Option<String>, String> {
    let safe_slot = sanitize_single_segment(&slot_id, "slot_1");
    let mut path = resolve_subdir(&app, "saves")?;
    path.push(format!("{safe_slot}.json"));
    if !path.exists() {
        return Ok(None);
    }
    let text = fs::read_to_string(&path).map_err(|e| format!("Read slot failed: {e}"))?;
    Ok(Some(text))
}

#[tauri::command]
fn save_foldsave_file(
    app: AppHandle,
    default_file_name: String,
    content: String,
) -> Result<String, String> {
    let safe_name = sanitize_single_segment(&default_file_name, "foldout-tactics.foldsave");
    let mut path = resolve_subdir(&app, "exports")?;
    path.push(safe_name);
    atomic_write_string(&path, &content)?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn platform_unlock_achievement(app: AppHandle, achievement_id: String) -> Result<bool, String> {
    let safe_id = sanitize_single_segment(&achievement_id, "unknown");
    let mut path = resolve_subdir(&app, "saves")?;
    path.push("achievements.json");

    let mut list: Vec<String> = if path.exists() {
        fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str::<Vec<String>>(&s).ok())
            .unwrap_or_default()
    } else {
        Vec::new()
    };

    if !list.iter().any(|x| x == &safe_id) {
        list.push(safe_id);
        let serialized =
            serde_json::to_string_pretty(&list).map_err(|e| format!("Serialize failed: {e}"))?;
        atomic_write_string(&path, &serialized)?;
    }

    #[cfg(feature = "steamworks")]
    {
        // Hook point for official Steamworks SDK `user_stats().set_achievement(&safe_id)`
    }

    Ok(true)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            platform_info,
            platform_save_slot,
            platform_load_slot,
            save_foldsave_file,
            platform_unlock_achievement
        ])
        .run(tauri::generate_context!())
        .expect("error while running Foldout Tactics desktop application");
}
