use std::{fs, io::Write, path::{Path, PathBuf}, sync::Mutex};
use tauri::Manager;

static WRITE_LOCK: Mutex<()> = Mutex::new(());

fn directory(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    // The development WebView has a different origin, but Tauri uses the same app ID.
    if cfg!(debug_assertions) {
        return app.path().data_dir()
            .map(|path| path.join("FrostForge/pocpet/saves/development/backups"))
            .map_err(|e| e.to_string());
    }
    app.path().app_local_data_dir().map(|path| path.join("backups")).map_err(|e| e.to_string())
}

fn atomic_write(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let temporary = path.with_extension("tmp");
    let mut file = fs::File::create(&temporary).map_err(|e| e.to_string())?;
    file.write_all(bytes).and_then(|_| file.sync_all()).map_err(|e| e.to_string())?;
    drop(file);
    fs::rename(temporary, path).map_err(|e| e.to_string())?;
    #[cfg(unix)]
    if let Some(parent) = path.parent() {
        fs::File::open(parent).and_then(|dir| dir.sync_all()).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn history_files(dir: &Path) -> Result<Vec<PathBuf>, String> {
    if !dir.exists() { return Ok(Vec::new()); }
    let mut files = Vec::new();
    for entry in fs::read_dir(dir).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with("daily-") && name.ends_with(".json") && name.len() == 21
            && name.as_bytes()[6..16].iter().all(|b| b.is_ascii_digit() || *b == b'-') {
            files.push(entry.path());
        }
    }
    files.sort();
    Ok(files)
}

#[derive(serde::Serialize)]
pub struct BackupFiles {
    files: Vec<String>,
    warnings: Vec<String>,
}

fn read_backup_in(dir: &Path) -> Result<BackupFiles, String> {
    let mut result = BackupFiles { files: Vec::new(), warnings: Vec::new() };
    for path in history_files(dir)? {
        match fs::read_to_string(&path) {
            Ok(text) => result.files.push(text),
            Err(error) => result.warnings.push(format!("{}: {error}", path.display())),
        }
    }
    Ok(result)
}

#[tauri::command]
pub fn read_backup_files(app: tauri::AppHandle) -> Result<BackupFiles, String> {
    read_backup_in(&directory(&app)?)
}

#[tauri::command]
pub fn read_backup_latest(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let path = directory(&app)?.join("pocpet-auto-backup.pocpet");
    if !path.exists() { return Ok(None); }
    fs::read_to_string(path).map(Some).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn write_backup_files(app: tauri::AppHandle, snapshot: String) -> Result<(), String> {
    let _guard = WRITE_LOCK.lock().map_err(|e| e.to_string())?;
    write_backup_in(&directory(&app)?, &snapshot)
}

fn read_recent_in(dir: &Path) -> Result<BackupFiles, String> {
    let mut result = BackupFiles { files: Vec::new(), warnings: Vec::new() };
    for name in ["recent.pocpet", "recent-previous.pocpet"] {
        match fs::read_to_string(dir.join(name)) {
            Ok(text) => result.files.push(text),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {},
            Err(error) => result.warnings.push(format!("{name}: {error}")),
        }
    }
    Ok(result)
}

fn write_recent_in(dir: &Path, text: &str) -> Result<(), String> {
    if !is_recent_save_text(text) { return Err("Invalid recent save".into()); }
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let latest = dir.join("recent.pocpet");
    match fs::read_to_string(&latest) {
        Ok(previous) if previous == text => return Ok(()),
        Ok(previous) if is_recent_save_text(&previous) => {
            atomic_write(&dir.join("recent-previous.pocpet"), previous.as_bytes())?;
        },
        Ok(_) => {}, // A damaged latest file must not replace the previous good copy.
        Err(error) if error.kind() == std::io::ErrorKind::NotFound || error.kind() == std::io::ErrorKind::InvalidData => {},
        Err(error) => return Err(error.to_string()),
    }
    atomic_write(&latest, text.as_bytes())
}

fn is_recent_save_text(text: &str) -> bool {
    if !is_supported_backup_text(text) { return false; }
    let Ok(value) = serde_json::from_str::<serde_json::Value>(text) else { return false; };
    let pet = &value["pet"];
    value["schemaVersion"].as_u64() == Some(2)
        && pet["saveMetadata"]["id"].as_str().is_some_and(|id| !id.is_empty())
        && ["level", "hunger", "mood", "cleanliness", "energy", "health", "coins", "hearts", "lastUpdatedAt"].iter().all(|key| pet[key].is_number())
        && ["inventory", "actionStreak", "pomodoro"].iter().all(|key| pet[key].is_object())
        && pet["isSleeping"].is_boolean()
}

#[tauri::command]
pub fn read_recent_saves(app: tauri::AppHandle) -> Result<BackupFiles, String> {
    read_recent_in(&directory(&app)?)
}

#[tauri::command]
pub fn write_recent_save(app: tauri::AppHandle, text: String) -> Result<(), String> {
    let _guard = WRITE_LOCK.lock().map_err(|e| e.to_string())?;
    write_recent_in(&directory(&app)?, &text)
}

fn is_supported_backup_text(text: &str) -> bool {
    let text = text.trim();
    if text.starts_with("POCPET-SAVE-v2:") { return true; }
    let Ok(value) = serde_json::from_str::<serde_json::Value>(text) else { return false; };
    // The frontend fully validates the save before invoking this command.
    // Accept its JSON envelopes as well as existing protected recovery copies.
    matches!(value["app"].as_str(), Some("PocPet" | "Pocpet-Mint"))
        && matches!(value["schemaVersion"].as_u64(), Some(1 | 2))
        && value["exportedAt"].as_str().is_some_and(|time| !time.is_empty())
        && value["pet"].is_object()
}

fn write_backup_in(dir: &Path, snapshot: &str) -> Result<(), String> {
    let value: serde_json::Value = serde_json::from_str(&snapshot).map_err(|e| e.to_string())?;
    let date = value["dateKey"].as_str().ok_or("Missing backup date")?;
    if date.len() != 10 || !date.bytes().all(|b| b.is_ascii_digit() || b == b'-') { return Err("Invalid backup date".into()); }
    let text = value["text"].as_str().ok_or("Missing backup text")?;
    if !is_supported_backup_text(text) { return Err("Invalid backup text".into()); }
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    atomic_write(&dir.join(format!("daily-{date}.json")), snapshot.as_bytes())?;
    atomic_write(&dir.join("pocpet-auto-backup.pocpet"), text.as_bytes())?;
    let files = history_files(dir)?;
    for path in files.iter().take(files.len().saturating_sub(7)) {
        fs::remove_file(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_directory(case: &str) -> PathBuf {
        // Keep fixtures beside the test binary, away from the player profile and system temp.
        let binary = std::env::current_exe().unwrap();
        let unique = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos();
        let dir = binary.parent().unwrap().join(format!("pocpet-{case}-test-{unique}"));
        fs::create_dir(&dir).unwrap();
        dir
    }

    #[test]
    fn accepts_the_current_compact_save_for_recent_and_daily_backups() {
        let text = include_str!("../../docs/test-saves/full-facilities.pocpet.json");
        assert!(is_recent_save_text(text));
        let dir = test_directory("compact");
        let snapshot = serde_json::json!({"dateKey": "2026-12-16", "text": text}).to_string();
        write_recent_in(&dir, text).unwrap();
        write_backup_in(&dir, &snapshot).unwrap();
        assert_eq!(read_recent_in(&dir).unwrap().files, vec![text]);
        assert_eq!(read_backup_in(&dir).unwrap().files, vec![snapshot]);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn recent_saves_survive_partial_writes_and_keep_an_independent_previous_copy() {
        let dir = test_directory("recent");
        let fixture: serde_json::Value = serde_json::from_str(include_str!("../../scripts/fixtures/pocpet-1.8.0-backup.json")).unwrap();
        let first = fixture["text"].as_str().unwrap();
        let mut changed: serde_json::Value = serde_json::from_str(first).unwrap();
        changed["pet"]["coins"] = 9876.into();
        let second = changed.to_string();
        write_recent_in(&dir, first).unwrap();
        write_recent_in(&dir, &second).unwrap();
        assert_eq!(read_recent_in(&dir).unwrap().files, vec![second.clone(), first.to_string()]);
        assert!(history_files(&dir).unwrap().is_empty(), "recent saves must not consume daily history slots");

        let latest = dir.join("recent.pocpet");
        fs::create_dir(latest.with_extension("tmp")).unwrap();
        assert!(write_recent_in(&dir, first).is_err());
        assert_eq!(fs::read_to_string(&latest).unwrap(), second);
        assert_eq!(fs::read_to_string(dir.join("recent-previous.pocpet")).unwrap(), second);
        fs::remove_dir(latest.with_extension("tmp")).unwrap();

        fs::write(&latest, b"{truncated").unwrap();
        write_recent_in(&dir, first).unwrap();
        assert_eq!(read_recent_in(&dir).unwrap().files, vec![first.to_string(), second.clone()]);
        fs::write(&latest, [0xff, 0xfe]).unwrap();
        let read = read_recent_in(&dir).unwrap();
        assert_eq!(read.files, vec![second]);
        assert_eq!(read.warnings.len(), 1);
        write_recent_in(&dir, first).unwrap();
        let before = read_recent_in(&dir).unwrap().files;
        changed["pet"] = serde_json::json!({});
        assert!(write_recent_in(&dir, &changed.to_string()).is_err());
        assert_eq!(read_recent_in(&dir).unwrap().files, before);
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn accepts_current_frontend_json_and_replaces_the_same_day() {
        // Captured from createSaveFileText, rather than a hand-written format stub.
        let fixture = include_str!("../../scripts/fixtures/pocpet-1.8.0-backup.json");
        let dir = test_directory("backup-json");
        let mut snapshot: serde_json::Value = serde_json::from_str(fixture).unwrap();
        write_backup_in(&dir, fixture).unwrap();
        let latest = dir.join("pocpet-auto-backup.pocpet");
        assert_eq!(fs::read_to_string(&latest).unwrap(), snapshot["text"].as_str().unwrap());
        let mut save: serde_json::Value = serde_json::from_str(snapshot["text"].as_str().unwrap()).unwrap();
        assert_eq!(save["schemaVersion"], 2);
        save["pet"]["coins"] = 4321.into();
        snapshot["text"] = save.to_string().into();
        snapshot["savedAt"] = (snapshot["savedAt"].as_u64().unwrap() + 1000).into();
        write_backup_in(&dir, &snapshot.to_string()).unwrap();
        assert_eq!(history_files(&dir).unwrap().len(), 1);
        assert_eq!(fs::read_to_string(&latest).unwrap(), save.to_string());
        let history = read_backup_in(&dir).unwrap();
        assert!(history.warnings.is_empty());
        assert_eq!(serde_json::from_str::<serde_json::Value>(&history.files[0]).unwrap(), snapshot);

        // Reject unrelated/future data before changing either existing file.
        for invalid in [
            "{}", "[]", "not JSON",
            r#"{"app":"AnotherApp","schemaVersion":2,"exportedAt":"2026-09-13T04:00:00.000Z","pet":{}}"#,
            r#"{"app":"PocPet","schemaVersion":3,"exportedAt":"2026-09-13T04:00:00.000Z","pet":{}}"#,
            r#"{"app":"PocPet","schemaVersion":2,"exportedAt":"2026-09-13T04:00:00.000Z","pet":null}"#,
        ] {
            let mut bad = snapshot.clone();
            bad["text"] = invalid.into();
            assert!(write_backup_in(&dir, &bad.to_string()).is_err());
            assert_eq!(fs::read_to_string(&latest).unwrap(), save.to_string());
            assert_eq!(read_backup_in(&dir).unwrap().files, history.files);
        }
        // A failed replacement preserves the last valid backup and can be retried.
        let daily = dir.join("daily-2026-09-13.json");
        fs::create_dir(daily.with_extension("tmp")).unwrap();
        assert!(write_backup_in(&dir, fixture).is_err());
        assert_eq!(fs::read_to_string(&latest).unwrap(), save.to_string());
        assert_eq!(read_backup_in(&dir).unwrap().files, history.files);
        fs::remove_dir(daily.with_extension("tmp")).unwrap();
        write_backup_in(&dir, fixture).unwrap();
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn accepts_legacy_json_and_protected_backups() {
        let protected = include_str!("../../scripts/fixtures/pocpet-mint-1.0.1-export.pocpet");
        assert!(is_supported_backup_text(protected));
        let fixture: serde_json::Value = serde_json::from_str(include_str!("../../scripts/fixtures/pocpet-1.8.0-backup.json")).unwrap();
        let mut legacy: serde_json::Value = serde_json::from_str(fixture["text"].as_str().unwrap()).unwrap();
        legacy["schemaVersion"] = 1.into();
        for app in ["PocPet", "Pocpet-Mint"] {
            legacy["app"] = app.into();
            assert!(is_supported_backup_text(&legacy.to_string()));
        }
    }

    #[test]
    fn retains_seven_dates_and_preserves_file_when_write_fails() {
        let dir = test_directory("backup");
        for day in 1..=9 {
            let snapshot = serde_json::json!({"dateKey": format!("2026-09-{day:02}"), "text": format!("POCPET-SAVE-v2:{day}")});
            write_backup_in(&dir, &snapshot.to_string()).unwrap();
        }
        assert_eq!(history_files(&dir).unwrap().len(), 7);
        let latest = dir.join("pocpet-auto-backup.pocpet");
        assert_eq!(fs::read_to_string(&latest).unwrap(), "POCPET-SAVE-v2:9");
        assert!(write_backup_in(&dir, r#"{"dateKey":"../invalid","text":"bad"}"#).is_err());
        fs::create_dir(latest.with_extension("tmp")).unwrap();
        assert!(atomic_write(&latest, b"replacement").is_err());
        assert_eq!(fs::read_to_string(&latest).unwrap(), "POCPET-SAVE-v2:9");
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn unreadable_history_does_not_hide_other_files_or_block_next_backup() {
        let dir = test_directory("backup-read");
        let snapshot = serde_json::json!({"dateKey": "2026-09-01", "text": "POCPET-SAVE-v2:first"});
        write_backup_in(&dir, &snapshot.to_string()).unwrap();
        let bad_file = dir.join("daily-2026-09-02.json");
        fs::write(&bad_file, [0xff, 0xfe]).unwrap();
        let result = read_backup_in(&dir).unwrap();
        assert_eq!(result.files, vec![snapshot.to_string()]);
        assert_eq!(result.warnings.len(), 1);
        assert!(result.warnings[0].contains("daily-2026-09-02.json"));
        let next = serde_json::json!({"dateKey": "2026-09-03", "text": "POCPET-SAVE-v2:next"});
        write_backup_in(&dir, &next.to_string()).unwrap();
        assert_eq!(read_backup_in(&dir).unwrap().files.len(), 2);
        assert_eq!(fs::read_to_string(dir.join("pocpet-auto-backup.pocpet")).unwrap(), "POCPET-SAVE-v2:next");
        assert_eq!(fs::read(bad_file).unwrap(), [0xff, 0xfe]);
        fs::remove_dir_all(&dir).unwrap();
    }
}
