use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use crate::error::{AppError, AppResult};

static TMP_COUNTER: AtomicU64 = AtomicU64::new(0);

/// Ensures `rel_path` stays strictly inside `vault_root` (blocks `..`, absolute paths,
/// and symlink escapes even when the final target file does not exist yet).
pub fn resolve_safe_path(vault_root: &Path, rel_path: &Path) -> AppResult<PathBuf> {
    if rel_path.as_os_str().is_empty() || rel_path == Path::new(".") {
        return Err(AppError::UnsafePath("empty or root relative path not allowed".into()));
    }
    if rel_path.is_absolute() {
        return Err(AppError::UnsafePath("absolute path not allowed".into()));
    }
    for comp in rel_path.components() {
        if matches!(comp, Component::ParentDir | Component::Prefix(_) | Component::RootDir) {
            return Err(AppError::UnsafePath("path traversal detected".into()));
        }
    }
    let candidate = vault_root.join(rel_path);
    if vault_root.exists() {
        let canon_root = fs::canonicalize(vault_root)?;
        let mut probe = candidate.as_path();
        loop {
            if probe.exists() {
                let canon_probe = fs::canonicalize(probe)?;
                if !canon_probe.starts_with(&canon_root) {
                    return Err(AppError::UnsafePath("symlink escapes vault root".into()));
                }
                break;
            }
            match probe.parent() {
                Some(parent) => probe = parent,
                None => break,
            }
        }
    }
    Ok(candidate)
}

/// Atomically writes UTF-8 content by writing a unique temp file in the same directory,
/// syncing to disk, and renaming into place.
pub fn atomic_write(target: &Path, content: &str) -> AppResult<()> {
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent)?;
    }
    let seq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let tmp_name = format!(
        ".{}.{}.{}.tmp",
        target
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("localnote"),
        std::process::id(),
        seq
    );
    let tmp_path = target.with_file_name(tmp_name);
    let write_res = (|| -> std::io::Result<()> {
        let mut file = fs::File::create(&tmp_path)?;
        file.write_all(content.as_bytes())?;
        file.sync_all()?;
        fs::rename(&tmp_path, target)?;
        Ok(())
    })();
    if let Err(err) = write_res {
        let _ = fs::remove_file(&tmp_path);
        return Err(err.into());
    }
    Ok(())
}
