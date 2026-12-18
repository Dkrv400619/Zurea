use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::Manager;

#[derive(Debug, Serialize, Deserialize)]
struct SafetyBackupMeta {
    id: String,
    label: String,
    created_at: String,
    size_bytes: u64,
}

fn workspace_local_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app_data_dir: {e}"))?;
    let dir = base.join("workspace-local");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create workspace-local dir: {e}"))?;
    Ok(dir)
}

fn safety_backups_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = workspace_local_dir(app)?.join("safety-backups");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create safety-backups dir: {e}"))?;
    Ok(dir)
}

fn sanitize_backup_id(raw: &str) -> Result<String, String> {
    let clean: String = raw
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .take(64)
        .collect();
    if clean.is_empty() {
        return Err("Invalid backup id".to_string());
    }
    Ok(clean)
}

/// Atomic file write: writes to `<path>.tmp`, flushes to disk, and renames to `<path>`.
fn write_atomic(target: &Path, content: &[u8]) -> Result<(), String> {
    let tmp = target.with_extension("json.tmp");
    {
        let mut file =
            fs::File::create(&tmp).map_err(|e| format!("Failed to create temp file: {e}"))?;
        file.write_all(content)
            .map_err(|e| format!("Failed to write temp file: {e}"))?;
        file.sync_all()
            .map_err(|e| format!("Failed to sync temp file: {e}"))?;
    }
    fs::rename(&tmp, target).map_err(|e| format!("Failed to rename temp file: {e}"))?;
    Ok(())
}

#[tauri::command]
fn save_local_snapshot(app: tauri::AppHandle, json: String) -> Result<(), String> {
    let target = workspace_local_dir(&app)?.join("workspace.json");
    write_atomic(&target, json.as_bytes())
}

#[tauri::command]
fn load_local_snapshot(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let target = workspace_local_dir(&app)?.join("workspace.json");
    if !target.exists() {
        return Ok(None);
    }
    let data =
        fs::read_to_string(&target).map_err(|e| format!("Failed to read workspace.json: {e}"))?;
    Ok(Some(data))
}

#[tauri::command]
fn save_safety_backup(
    app: tauri::AppHandle,
    id: String,
    _label: String,
    json: String,
) -> Result<String, String> {
    let safe_id = sanitize_backup_id(&id)?;
    let target = safety_backups_dir(&app)?.join(format!("{safe_id}.json"));
    write_atomic(&target, json.as_bytes())?;
    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
fn list_safety_backups(app: tauri::AppHandle) -> Result<Vec<SafetyBackupMeta>, String> {
    let dir = safety_backups_dir(&app)?;
    let mut items = Vec::new();
    let entries = fs::read_dir(&dir).map_err(|e| format!("Failed to read backups dir: {e}"))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()) != Some("json") {
            continue;
        }
        let Ok(meta) = entry.metadata() else { continue };
        let Ok(raw) = fs::read_to_string(&path) else { continue };
        let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) else { continue };
        let id = val
            .get("id")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string();
        if id.is_empty() {
            continue;
        }
        let label = val
            .get("label")
            .and_then(|v| v.as_str())
            .unwrap_or(&id)
            .to_string();
        let created_at = val
            .get("createdAt")
            .and_then(|v| v.as_str())
            .unwrap_or_default()
            .to_string();
        items.push(SafetyBackupMeta {
            id,
            label,
            created_at,
            size_bytes: meta.len(),
        });
    }
    items.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(items)
}

#[tauri::command]
fn load_safety_backup(app: tauri::AppHandle, id: String) -> Result<Option<String>, String> {
    let safe_id = sanitize_backup_id(&id)?;
    let target = safety_backups_dir(&app)?.join(format!("{safe_id}.json"));
    if !target.exists() {
        return Ok(None);
    }
    let data =
        fs::read_to_string(&target).map_err(|e| format!("Failed to read safety backup: {e}"))?;
    Ok(Some(data))
}

#[tauri::command]
fn delete_safety_backup(app: tauri::AppHandle, id: String) -> Result<(), String> {
    let safe_id = sanitize_backup_id(&id)?;
    let target = safety_backups_dir(&app)?.join(format!("{safe_id}.json"));
    if target.exists() {
        fs::remove_file(&target).map_err(|e| format!("Failed to remove safety backup: {e}"))?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            save_local_snapshot,
            load_local_snapshot,
            save_safety_backup,
            list_safety_backups,
            load_safety_backup,
            delete_safety_backup
        ])
        .run(tauri::generate_context!())
        .expect("error while running Zurea desktop application");
}
