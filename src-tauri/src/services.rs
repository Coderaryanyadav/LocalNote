use std::fs;
use std::path::Path;

use crate::db::{Database, DocumentMeta, Folder, Workspace};
use crate::error::{AppError, AppResult};
use crate::fs_ops::{atomic_write, resolve_safe_path};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SyncStatus {
    InSync,
    ExternallyModified,
    MissingOnDisk,
}

pub struct WorkspaceService<'a> {
    pub db: &'a Database,
}

impl<'a> WorkspaceService<'a> {
    pub fn create(&self, id: &str, name: &str, root_path: &Path) -> AppResult<Workspace> {
        let trimmed = root_path.to_string_lossy().trim().to_string();
        let ws = Workspace {
            id: id.to_string(),
            name: name.to_string(),
            root_path: trimmed.clone(),
        };
        self.db.create_workspace(&ws)?;
        fs::create_dir_all(Path::new(&trimmed))?;
        Ok(ws)
    }

    pub fn list(&self) -> AppResult<Vec<Workspace>> {
        self.db.list_workspaces()
    }

    pub fn create_folder(
        &self,
        id: &str,
        workspace_id: &str,
        parent_id: Option<String>,
        name: &str,
    ) -> AppResult<Folder> {
        let folder = Folder {
            id: id.to_string(),
            workspace_id: workspace_id.to_string(),
            parent_id,
            name: name.to_string(),
        };
        self.db.create_folder(&folder)?;
        Ok(folder)
    }

    /// Creates a document with Markdown file as the authoritative content store
    /// and records its initial revision in SQLite.
    pub fn create_document(
        &self,
        vault_root: &Path,
        meta: &DocumentMeta,
        markdown: &str,
    ) -> AppResult<DocumentMeta> {
        let target = resolve_safe_path(vault_root, Path::new(&meta.content_path))?;
        self.db.upsert_document(meta)?;
        atomic_write(&target, markdown)?;
        let _ = self.db.with_conn(|conn| {
            crate::versioning::record_revision(conn, &meta.id, markdown, "create")
        })?;
        Ok(meta.clone())
    }

    /// Reads authoritative Markdown content from disk.
    pub fn read_document(&self, vault_root: &Path, id: &str) -> AppResult<(DocumentMeta, String)> {
        let meta = self.db.get_document(id)?;
        let target = resolve_safe_path(vault_root, Path::new(&meta.content_path))?;
        if !target.exists() {
            return Err(AppError::NotFound(format!(
                "markdown file missing: {}",
                meta.content_path
            )));
        }
        let content = fs::read_to_string(&target)?;
        Ok((meta, content))
    }

    /// Updates Markdown content atomically on disk, records a deduplicated revision,
    /// and bumps metadata timestamp.
    pub fn update_document(
        &self,
        vault_root: &Path,
        id: &str,
        markdown: &str,
    ) -> AppResult<DocumentMeta> {
        let meta = self.db.get_document(id)?;
        let target = resolve_safe_path(vault_root, Path::new(&meta.content_path))?;
        atomic_write(&target, markdown)?;
        self.db.upsert_document(&meta)?;
        let _ = self.db.with_conn(|conn| {
            crate::versioning::record_revision(conn, id, markdown, "save")
        })?;
        Ok(meta)
    }

    /// Detects whether the Markdown file was deleted or modified outside the app.
    pub fn check_sync_status(
        &self,
        vault_root: &Path,
        id: &str,
        expected_content: &str,
    ) -> AppResult<SyncStatus> {
        let meta = self.db.get_document(id)?;
        let target = resolve_safe_path(vault_root, Path::new(&meta.content_path))?;
        if !target.exists() {
            return Ok(SyncStatus::MissingOnDisk);
        }
        let disk = fs::read_to_string(&target)?;
        if disk == expected_content {
            Ok(SyncStatus::InSync)
        } else {
            Ok(SyncStatus::ExternallyModified)
        }
    }

    /// Records a recoverable deletion snapshot in SQLite, removes metadata,
    /// and deletes the backing Markdown file safely if present.
    pub fn delete_document(&self, vault_root: &Path, id: &str) -> AppResult<()> {
        let meta = self.db.get_document(id)?;
        let target = resolve_safe_path(vault_root, Path::new(&meta.content_path))?;
        let existing_content = if target.exists() {
            fs::read_to_string(&target)?
        } else {
            String::new()
        };
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        self.db.with_conn(|conn| {
            crate::versioning::record_deleted_document(
                conn,
                &crate::versioning::DeletedDocumentRecord {
                    id: format!("del-{id}-{}-{nanos}", std::process::id()),
                    doc_id: meta.id.clone(),
                    title: meta.title.clone(),
                    original_path: meta.content_path.clone(),
                    content: existing_content,
                },
            )
        })?;
        self.db.delete_document(id)?;
        // Purge full-text revisions when deleting a private note so sensitive history is not retained.
        if meta.is_private {
            let _ = self.db.with_conn(|conn| {
                conn.execute(
                    "DELETE FROM document_revisions WHERE doc_id = ?1",
                    rusqlite::params![id],
                )
                .map_err(AppError::from)
            })?;
        }
        if target.exists() {
            fs::remove_file(&target)?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn temp_vault(name: &str) -> PathBuf {
        let path = PathBuf::from(format!("/tmp/localnote-p6-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&path);
        path
    }

    #[test]
    fn markdown_crud_unicode_and_external_edit_detection() {
        let root = temp_vault("crud");
        let db = Database::open_in_memory().unwrap();
        let svc = WorkspaceService { db: &db };

        svc.create("ws-1", "Study", &root).unwrap();
        svc.create_folder("f-1", "ws-1", None, "Notes").unwrap();

        let meta = DocumentMeta {
            id: "d-1".into(),
            workspace_id: "ws-1".into(),
            folder_id: Some("f-1".into()),
            project_id: None,
            title: "Unicode Note".into(),
            kind: "note".into(),
            content_path: "notes/unicode.md".into(),
            is_private: false,
            starred: false,
        };

        let initial = "# Café & 日本語\n\nInitial content.";
        svc.create_document(&root, &meta, initial).unwrap();
        let (_, read_back) = svc.read_document(&root, "d-1").unwrap();
        assert_eq!(read_back, initial);
        assert_eq!(
            svc.check_sync_status(&root, "d-1", initial).unwrap(),
            SyncStatus::InSync
        );

        // Simulate external modification outside the app
        let disk_path = resolve_safe_path(&root, Path::new(&meta.content_path)).unwrap();
        fs::write(&disk_path, "# Edited externally").unwrap();
        assert_eq!(
            svc.check_sync_status(&root, "d-1", initial).unwrap(),
            SyncStatus::ExternallyModified
        );

        // Simulate external deletion
        fs::remove_file(&disk_path).unwrap();
        assert_eq!(
            svc.check_sync_status(&root, "d-1", initial).unwrap(),
            SyncStatus::MissingOnDisk
        );

        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn update_and_delete_document_cleanly() {
        let root = temp_vault("del");
        let db = Database::open_in_memory().unwrap();
        let svc = WorkspaceService { db: &db };

        svc.create("ws-1", "Study", &root).unwrap();
        let meta = DocumentMeta {
            id: "d-2".into(),
            workspace_id: "ws-1".into(),
            folder_id: None,
            project_id: None,
            title: "Draft".into(),
            kind: "document".into(),
            content_path: "draft.md".into(),
            is_private: false,
            starred: true,
        };

        svc.create_document(&root, &meta, "v1").unwrap();
        svc.update_document(&root, "d-2", "v2 updated").unwrap();
        assert_eq!(svc.read_document(&root, "d-2").unwrap().1, "v2 updated");

        // Regression test: revisions MUST be automatically recorded on create & update
        let revs = db
            .with_conn(|conn| crate::versioning::list_revisions(conn, "d-2"))
            .unwrap();
        assert_eq!(revs.len(), 2);

        svc.delete_document(&root, "d-2").unwrap();
        assert!(!root.join("draft.md").exists());
        assert!(svc.read_document(&root, "d-2").is_err());

        // Regression test: recoverable deletion snapshot MUST exist in SQLite
        let del_count: i64 = db
            .with_conn(|conn| {
                conn.query_row(
                    "SELECT COUNT(*) FROM deleted_documents WHERE doc_id = 'd-2'",
                    [],
                    |r| r.get(0),
                )
                .map_err(AppError::from)
            })
            .unwrap();
        assert_eq!(del_count, 1);

        let _ = fs::remove_dir_all(&root);
    }
}
