use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::error::AppResult;
use crate::fs_ops::{atomic_write, resolve_safe_path};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ImportReport {
    pub imported: Vec<String>,
    pub skipped_duplicates: Vec<String>,
    pub unsupported: Vec<String>,
}

/// Imports `.md` files recursively from `source_dir` into `vault_root` without overwriting existing files.
pub fn import_markdown_folder(source_dir: &Path, vault_root: &Path) -> AppResult<ImportReport> {
    let mut report = ImportReport::default();
    fs::create_dir_all(vault_root)?;
    visit_dir(source_dir, source_dir, vault_root, &mut report)?;
    Ok(report)
}

fn visit_dir(
    root: &Path,
    dir: &Path,
    vault_root: &Path,
    report: &mut ImportReport,
) -> AppResult<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let file_type = entry.file_type()?;
        if file_type.is_symlink() {
            continue;
        }
        let path = entry.path();
        if file_type.is_dir() {
            visit_dir(root, &path, vault_root, report)?;
            continue;
        }
        let rel = path.strip_prefix(root).unwrap_or(&path);
        let rel_str = rel.to_string_lossy().to_string();
        let is_md = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("md"))
            .unwrap_or(false);
        if !is_md {
            report.unsupported.push(rel_str);
            continue;
        }
        let dest = resolve_safe_path(vault_root, rel)?;
        if dest.exists() {
            report.skipped_duplicates.push(rel_str);
            continue;
        }
        let content = match fs::read_to_string(&path) {
            Ok(c) => c,
            Err(_) => {
                report.unsupported.push(rel_str);
                continue;
            }
        };
        atomic_write(&dest, &content)?;
        report.imported.push(rel_str);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn imports_markdown_skips_duplicates_and_reports_unsupported() {
        let pid = std::process::id();
        let src = PathBuf::from(format!("/tmp/localnote-imp-src-{pid}"));
        let dst = PathBuf::from(format!("/tmp/localnote-imp-dst-{pid}"));
        let _ = fs::remove_dir_all(&src);
        let _ = fs::remove_dir_all(&dst);
        fs::create_dir_all(src.join("nested")).unwrap();
        fs::write(src.join("hello.md"), "# Hello").unwrap();
        fs::write(src.join("nested/note.md"), "# Nested").unwrap();
        fs::write(src.join("image.png"), b"png").unwrap();

        let r1 = import_markdown_folder(&src, &dst).unwrap();
        assert_eq!(r1.imported.len(), 2);
        assert_eq!(r1.unsupported.len(), 1);
        assert_eq!(r1.skipped_duplicates.len(), 0);

        let r2 = import_markdown_folder(&src, &dst).unwrap();
        assert_eq!(r2.imported.len(), 0);
        assert_eq!(r2.skipped_duplicates.len(), 2);

        let _ = fs::remove_dir_all(&src);
        let _ = fs::remove_dir_all(&dst);
    }
}
