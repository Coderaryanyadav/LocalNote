use std::fs;
use std::path::Path;

use serde_json::{Map, Value};

use crate::error::AppResult;
use crate::fs_ops::{atomic_write, resolve_safe_path};

/// Ensures an Obsidian-compatible `.obsidian/` config folder and `Attachments/`
/// directory exist inside `vault_root` without overwriting existing user files.
pub fn ensure_obsidian_layout(vault_root: &Path) -> AppResult<()> {
    fs::create_dir_all(vault_root.join(".obsidian"))?;
    fs::create_dir_all(vault_root.join("Attachments"))?;
    Ok(())
}

/// Reads `.obsidian/app.json` safely, returning an empty JSON object if missing.
pub fn read_obsidian_app_config(vault_root: &Path) -> AppResult<Map<String, Value>> {
    let path = resolve_safe_path(vault_root, Path::new(".obsidian/app.json"))?;
    if !path.exists() {
        return Ok(Map::new());
    }
    let raw = fs::read_to_string(&path)?;
    let parsed: Value = serde_json::from_str(&raw).unwrap_or_else(|_| Value::Object(Map::new()));
    Ok(parsed.as_object().cloned().unwrap_or_default())
}

/// Merges `attachmentFolderPath` into `.obsidian/app.json` while preserving all
/// existing unknown keys owned by Obsidian or other tools.
pub fn set_attachment_folder(vault_root: &Path, folder_name: &str) -> AppResult<()> {
    ensure_obsidian_layout(vault_root)?;
    let mut cfg = read_obsidian_app_config(vault_root)?;
    cfg.insert(
        "attachmentFolderPath".to_string(),
        Value::String(folder_name.to_string()),
    );
    let path = resolve_safe_path(vault_root, Path::new(".obsidian/app.json"))?;
    let serialized = serde_json::to_string_pretty(&Value::Object(cfg)).unwrap_or_else(|_| "{}".into());
    atomic_write(&path, &serialized)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn preserves_unknown_obsidian_keys_and_creates_attachments() {
        let root = PathBuf::from(format!("/tmp/localnote-obs-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join(".obsidian")).unwrap();
        fs::write(
            root.join(".obsidian/app.json"),
            r#"{"vimMode":true,"alwaysUpdateLinks":true}"#,
        )
        .unwrap();

        set_attachment_folder(&root, "Attachments").unwrap();
        assert!(root.join("Attachments").is_dir());

        let cfg = read_obsidian_app_config(&root).unwrap();
        assert_eq!(cfg.get("vimMode"), Some(&Value::Bool(true)));
        assert_eq!(cfg.get("alwaysUpdateLinks"), Some(&Value::Bool(true)));
        assert_eq!(
            cfg.get("attachmentFolderPath"),
            Some(&Value::String("Attachments".into()))
        );

        let _ = fs::remove_dir_all(&root);
    }
}
