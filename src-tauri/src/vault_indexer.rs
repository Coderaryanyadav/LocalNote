use std::collections::HashSet;
use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::db::{Database, DocumentMeta, Folder};
use crate::error::AppResult;
use crate::versioning::content_checksum;

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct VaultScanReport {
    pub folders_indexed: usize,
    pub docs_indexed: usize,
    pub skipped_hidden: usize,
}

/// Scans an Obsidian-style filesystem vault and rebuilds SQLite folder & document
/// metadata strictly from the authoritative `.md` files on disk.
/// Never modifies or overwrites any user Markdown file.
pub fn rebuild_vault_index(
    db: &Database,
    workspace_id: &str,
    vault_root: &Path,
) -> AppResult<VaultScanReport> {
    let mut report = VaultScanReport::default();
    let mut seen_folders = HashSet::new();
    let mut seen_docs = HashSet::new();
    if !vault_root.exists() {
        return Ok(report);
    }
    // Load existing SQLite metadata once (eliminates N+1 queries and enables safe dedup).
    let mut existing_folders = db.list_folders(workspace_id)?;
    let existing_docs = db.list_documents(workspace_id)?;
    walk_vault(
        db,
        workspace_id,
        vault_root,
        vault_root,
        None,
        &mut existing_folders,
        &existing_docs,
        &mut seen_folders,
        &mut seen_docs,
        &mut report,
    )?;

    // Reconcile deletions: remove derived SQLite metadata rows for files that no longer exist on disk.
    for existing_doc in existing_docs {
        let lower_path = existing_doc.content_path.to_ascii_lowercase();
        if !seen_docs.contains(&lower_path) {
            let _ = db.delete_document(&existing_doc.id);
        }
    }

    // Reconcile deleted folders so removed folders disappear from Explorer too.
    for folder in existing_folders.iter().rev() {
        if !seen_folders.contains(&folder.id) && folder.id != "inbox" {
            let _ = db.delete_folder(&folder.id);
        }
    }

    Ok(report)
}

#[allow(clippy::too_many_arguments)]
fn walk_vault(
    db: &Database,
    workspace_id: &str,
    root: &Path,
    dir: &Path,
    parent_folder_id: Option<&str>,
    existing_folders: &mut Vec<Folder>,
    existing_docs: &[DocumentMeta],
    seen_folders: &mut HashSet<String>,
    seen_docs: &mut HashSet<String>,
    report: &mut VaultScanReport,
) -> AppResult<()> {
    let entries = fs::read_dir(dir)?;
    for entry in entries {
        let entry = entry?;
        let file_type = entry.file_type()?;
        if file_type.is_symlink() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            report.skipped_hidden += 1;
            continue;
        }
        let path = entry.path();
        if file_type.is_dir() {
            let rel = path.strip_prefix(root).unwrap_or(&path);
            let rel_str = rel.to_string_lossy().to_string();
            // Match existing folder by (parent_id, lowercase name) to prevent macOS Inbox/inbox dupes.
            let matched_id = existing_folders
                .iter()
                .find(|f| {
                    f.parent_id.as_deref() == parent_folder_id
                        && f.name.eq_ignore_ascii_case(&name)
                })
                .map(|f| f.id.clone());

            let folder_key = format!("{workspace_id}:{rel_str}");
            let folder_id = matched_id.unwrap_or_else(|| format!("fld-{}", content_checksum(&folder_key)));
            if seen_folders.insert(folder_id.clone()) {
                if !existing_folders.iter().any(|f| f.id == folder_id) {
                    let folder = Folder {
                        id: folder_id.clone(),
                        workspace_id: workspace_id.to_string(),
                        parent_id: parent_folder_id.map(str::to_string),
                        name,
                    };
                    db.create_folder(&folder)?;
                    existing_folders.push(folder);
                }
                report.folders_indexed += 1;
            }
            walk_vault(
                db,
                workspace_id,
                root,
                &path,
                Some(&folder_id),
                existing_folders,
                existing_docs,
                seen_folders,
                seen_docs,
                report,
            )?;
            continue;
        }

        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
            .unwrap_or_default();
        let is_supported = matches!(
            ext.as_str(),
            "md" | "txt"
                | "pdf"
                | "pptx"
                | "xlsx"
                | "xls"
                | "csv"
                | "docx"
                | "png"
                | "jpg"
                | "jpeg"
                | "webp"
                | "svg"
                | "json"
                | "html"
        );
        if !is_supported {
            continue;
        }

        let rel = path.strip_prefix(root).unwrap_or(&path);
        let rel_str = rel.to_string_lossy().replace('\\', "/");
        let rel_lower = rel_str.to_ascii_lowercase();
        seen_docs.insert(rel_lower.clone());

        // Preserve existing document metadata (id, title, is_private, starred, project_id) if already indexed.
        if let Some(prev) = existing_docs
            .iter()
            .find(|d| d.content_path.to_ascii_lowercase() == rel_lower)
        {
            if prev.folder_id.as_deref() != parent_folder_id || prev.content_path != rel_str {
                let mut updated = prev.clone();
                updated.folder_id = parent_folder_id.map(str::to_string);
                updated.content_path = rel_str.clone();
                db.upsert_document(&updated)?;
            }
            report.docs_indexed += 1;
            continue;
        }

        let doc_key = format!("{workspace_id}:{rel_str}");
        let doc_id = format!("doc-{}", content_checksum(&doc_key));
        // Keep extension on non-Markdown files so users see "Slides.pptx", "Sheet.xlsx", "Book.pdf".
        let title = if ext == "md" {
            path.file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("Untitled")
                .to_string()
        } else {
            path.file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("Untitled")
                .to_string()
        };

        let meta = DocumentMeta {
            id: doc_id,
            workspace_id: workspace_id.to_string(),
            folder_id: parent_folder_id.map(str::to_string),
            project_id: None,
            title,
            kind: "document".into(),
            content_path: rel_str,
            is_private: false,
            starred: false,
        };
        db.upsert_document(&meta)?;
        report.docs_indexed += 1;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Workspace;
    use std::path::PathBuf;

    #[test]
    fn rebuilds_derived_sqlite_index_from_markdown_vault() {
        let root = PathBuf::from(format!("/tmp/localnote-vault-idx-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(root.join(".obsidian")).unwrap();
        fs::create_dir_all(root.join("Projects/LocalNote")).unwrap();
        fs::write(root.join("Welcome.md"), "# Welcome").unwrap();
        fs::write(root.join("Projects/LocalNote/Architecture.MD"), "# Arch").unwrap();
        fs::write(root.join(".obsidian/app.json"), "{}").unwrap();

        // Fresh empty SQLite DB simulates complete index loss
        let db = Database::open_in_memory().unwrap();
        db.create_workspace(&Workspace {
            id: "ws-1".into(),
            name: "Vault".into(),
            root_path: root.to_string_lossy().to_string(),
        })
        .unwrap();

        let report = rebuild_vault_index(&db, "ws-1", &root).unwrap();
        assert_eq!(report.docs_indexed, 2);
        assert_eq!(report.folders_indexed, 2);
        assert!(report.skipped_hidden >= 1);

        let docs = db.list_documents("ws-1").unwrap();
        assert_eq!(docs.len(), 2);
        assert!(docs.iter().any(|d| d.title == "Welcome"));
        assert!(docs.iter().any(|d| d.title == "Architecture"));

        let _ = fs::remove_dir_all(&root);
    }
}
