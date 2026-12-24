use std::path::Path;
use std::sync::{Arc, Mutex};

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Workspace {
    pub id: String,
    pub name: String,
    pub root_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Folder {
    pub id: String,
    pub workspace_id: String,
    pub parent_id: Option<String>,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Project {
    pub id: String,
    pub workspace_id: String,
    pub name: String,
    pub description: String,
    pub status: String,
    pub progress: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DocumentMeta {
    pub id: String,
    pub workspace_id: String,
    pub folder_id: Option<String>,
    pub project_id: Option<String>,
    pub title: String,
    pub kind: String,
    pub content_path: String,
    pub is_private: bool,
    pub starred: bool,
}

#[derive(Clone)]
pub struct Database {
    conn: Arc<Mutex<Connection>>,
}

pub const MIGRATION_001: &str = r#"
CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    root_path TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS folders (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    parent_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','archived')),
    progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'document' CHECK (kind IN ('document','note')),
    content_path TEXT NOT NULL DEFAULT '',
    is_private INTEGER NOT NULL DEFAULT 0 CHECK (is_private IN (0,1)),
    starred INTEGER NOT NULL DEFAULT 0 CHECK (starred IN (0,1)),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_folders_workspace ON folders(workspace_id);
CREATE INDEX IF NOT EXISTS idx_projects_workspace ON projects(workspace_id);
CREATE INDEX IF NOT EXISTS idx_documents_workspace ON documents(workspace_id);
CREATE INDEX IF NOT EXISTS idx_documents_folder ON documents(folder_id);
CREATE INDEX IF NOT EXISTS idx_documents_project ON documents(project_id);
"#;

impl Database {
    pub fn open_file(path: &Path) -> AppResult<Self> {
        let conn = Connection::open(path)?;
        let db = Self::init_conn(conn)?;
        Ok(db)
    }

    pub fn open_in_memory() -> AppResult<Self> {
        let conn = Connection::open_in_memory()?;
        let db = Self::init_conn(conn)?;
        Ok(db)
    }

    fn init_conn(conn: Connection) -> AppResult<Self> {
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.pragma_update(None, "busy_timeout", 5000)?;
        let _ = conn.pragma_update_and_check(None, "journal_mode", "WAL", |_| Ok(()));
        let db = Self {
            conn: Arc::new(Mutex::new(conn)),
        };
        db.run_migrations()?;
        Ok(db)
    }

    pub fn run_migrations(&self) -> AppResult<()> {
        let mut conn = self.conn.lock().expect("db mutex poisoned");
        let tx = conn.transaction()?;
        tx.execute_batch(MIGRATION_001)?;
        let exists: Option<i64> = tx
            .query_row(
                "SELECT version FROM schema_migrations WHERE version = 1",
                [],
                |row| row.get(0),
            )
            .optional()?;
        if exists.is_none() {
            tx.execute(
                "INSERT INTO schema_migrations (version, name) VALUES (?1, ?2)",
                params![1, "001_initial_schema"],
            )?;
        }
        tx.commit()?;
        crate::productivity::migrate_productivity(&mut conn)?;
        crate::versioning::migrate_versioning(&mut conn)?;
        crate::monitoring::migrate_monitoring(&mut conn)?;
        crate::goals::migrate_goals(&mut conn)?;
        Ok(())
    }

    pub fn schema_version(&self) -> AppResult<i64> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let v: i64 = conn.query_row(
            "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
            [],
            |row| row.get(0),
        )?;
        Ok(v)
    }

    pub fn integrity_check(&self) -> AppResult<String> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let result: String =
            conn.query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
        Ok(result)
    }

    pub fn with_conn<T, F: FnOnce(&Connection) -> AppResult<T>>(&self, f: F) -> AppResult<T> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        f(&conn)
    }

    pub fn create_workspace(&self, ws: &Workspace) -> AppResult<()> {
        if ws.name.trim().is_empty() || ws.root_path.trim().is_empty() {
            return Err(AppError::Validation("workspace name and root_path are required".into()));
        }
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.execute(
            "INSERT INTO workspaces (id, name, root_path) VALUES (?1, ?2, ?3)",
            params![ws.id, ws.name.trim(), ws.root_path.trim()],
        )?;
        Ok(())
    }

    pub fn list_workspaces(&self) -> AppResult<Vec<Workspace>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare("SELECT id, name, root_path FROM workspaces ORDER BY name COLLATE NOCASE")?;
        let rows = stmt.query_map([], |r| {
            Ok(Workspace {
                id: r.get(0)?,
                name: r.get(1)?,
                root_path: r.get(2)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
    }

    pub fn create_folder(&self, f: &Folder) -> AppResult<()> {
        if f.name.trim().is_empty() {
            return Err(AppError::Validation("folder name is required".into()));
        }
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.execute(
            "INSERT INTO folders (id, workspace_id, parent_id, name) VALUES (?1, ?2, ?3, ?4)",
            params![f.id, f.workspace_id, f.parent_id, f.name.trim()],
        )?;
        Ok(())
    }

    pub fn list_folders(&self, workspace_id: &str) -> AppResult<Vec<Folder>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare(
            "SELECT id, workspace_id, parent_id, name FROM folders WHERE workspace_id = ?1 ORDER BY name COLLATE NOCASE",
        )?;
        let rows = stmt.query_map(params![workspace_id], |r| {
            Ok(Folder {
                id: r.get(0)?,
                workspace_id: r.get(1)?,
                parent_id: r.get(2)?,
                name: r.get(3)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
    }

    pub fn create_project(&self, p: &Project) -> AppResult<()> {
        if p.name.trim().is_empty() {
            return Err(AppError::Validation("project name is required".into()));
        }
        if !(0..=100).contains(&p.progress) {
            return Err(AppError::Validation("progress must be between 0 and 100".into()));
        }
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.execute(
            "INSERT INTO projects (id, workspace_id, name, description, status, progress) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![p.id, p.workspace_id, p.name.trim(), p.description, p.status, p.progress],
        )?;
        Ok(())
    }

    pub fn list_projects(&self, workspace_id: &str) -> AppResult<Vec<Project>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare(
            "SELECT id, workspace_id, name, description, status, progress FROM projects WHERE workspace_id = ?1 ORDER BY updated_at DESC",
        )?;
        let rows = stmt.query_map(params![workspace_id], |r| {
            Ok(Project {
                id: r.get(0)?,
                workspace_id: r.get(1)?,
                name: r.get(2)?,
                description: r.get(3)?,
                status: r.get(4)?,
                progress: r.get(5)?,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
    }

    pub fn update_project(&self, p: &Project) -> AppResult<()> {
        if p.name.trim().is_empty() {
            return Err(AppError::Validation("project name is required".into()));
        }
        if !(0..=100).contains(&p.progress) {
            return Err(AppError::Validation("progress must be between 0 and 100".into()));
        }
        let conn = self.conn.lock().expect("db mutex poisoned");
        let affected = conn.execute(
            "UPDATE projects SET name = ?2, description = ?3, status = ?4, progress = ?5, updated_at = datetime('now') WHERE id = ?1",
            params![p.id, p.name.trim(), p.description, p.status, p.progress],
        )?;
        if affected == 0 {
            return Err(AppError::NotFound(format!("project {}", p.id)));
        }
        Ok(())
    }

    pub fn delete_project(&self, id: &str) -> AppResult<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let affected = conn.execute("DELETE FROM projects WHERE id = ?1", params![id])?;
        if affected == 0 {
            return Err(AppError::NotFound(format!("project {id}")));
        }
        Ok(())
    }

    pub fn list_documents(&self, workspace_id: &str) -> AppResult<Vec<DocumentMeta>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let mut stmt = conn.prepare(
            "SELECT id, workspace_id, folder_id, project_id, title, kind, content_path, is_private, starred
             FROM documents WHERE workspace_id = ?1 ORDER BY updated_at DESC",
        )?;
        let rows = stmt.query_map(params![workspace_id], |r| {
            Ok(DocumentMeta {
                id: r.get(0)?,
                workspace_id: r.get(1)?,
                folder_id: r.get(2)?,
                project_id: r.get(3)?,
                title: r.get(4)?,
                kind: r.get(5)?,
                content_path: r.get(6)?,
                is_private: r.get::<_, i32>(7)? != 0,
                starred: r.get::<_, i32>(8)? != 0,
            })
        })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
    }

    pub fn upsert_document(&self, d: &DocumentMeta) -> AppResult<()> {
        if d.title.trim().is_empty() {
            return Err(AppError::Validation("document title is required".into()));
        }
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.execute(
            "INSERT INTO documents (id, workspace_id, folder_id, project_id, title, kind, content_path, is_private, starred)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             ON CONFLICT(id) DO UPDATE SET
               workspace_id = excluded.workspace_id,
               title = excluded.title,
               folder_id = excluded.folder_id,
               project_id = excluded.project_id,
               kind = excluded.kind,
               content_path = excluded.content_path,
               is_private = excluded.is_private,
               starred = excluded.starred,
               updated_at = datetime('now')",
            params![
                d.id,
                d.workspace_id,
                d.folder_id,
                d.project_id,
                d.title.trim(),
                d.kind,
                d.content_path,
                i32::from(d.is_private),
                i32::from(d.starred),
            ],
        )?;
        Ok(())
    }

    pub fn get_document(&self, id: &str) -> AppResult<DocumentMeta> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.query_row(
            "SELECT id, workspace_id, folder_id, project_id, title, kind, content_path, is_private, starred
             FROM documents WHERE id = ?1",
            params![id],
            |r| {
                Ok(DocumentMeta {
                    id: r.get(0)?,
                    workspace_id: r.get(1)?,
                    folder_id: r.get(2)?,
                    project_id: r.get(3)?,
                    title: r.get(4)?,
                    kind: r.get(5)?,
                    content_path: r.get(6)?,
                    is_private: r.get::<_, i32>(7)? != 0,
                    starred: r.get::<_, i32>(8)? != 0,
                })
            },
        )
        .optional()?
        .ok_or_else(|| AppError::NotFound(format!("document {id}")))
    }

    pub fn delete_document(&self, id: &str) -> AppResult<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let affected = conn.execute("DELETE FROM documents WHERE id = ?1", params![id])?;
        if affected == 0 {
            return Err(AppError::NotFound(format!("document {id}")));
        }
        Ok(())
    }

    pub fn delete_folder(&self, id: &str) -> AppResult<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let affected = conn.execute("DELETE FROM folders WHERE id = ?1", params![id])?;
        if affected == 0 {
            return Err(AppError::NotFound(format!("folder '{id}' not found")));
        }
        Ok(())
    }

    pub fn delete_workspace(&self, id: &str) -> AppResult<()> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        let affected = conn.execute("DELETE FROM workspaces WHERE id = ?1", params![id])?;
        if affected == 0 {
            return Err(AppError::NotFound(format!("workspace '{id}' not found")));
        }
        Ok(())
    }

    pub fn set_setting(&self, key: &str, value: &str) -> AppResult<()> {
        if key.trim().is_empty() {
            return Err(AppError::Validation("setting key is required".into()));
        }
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.execute(
            "INSERT INTO settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
            params![key.trim(), value],
        )?;
        Ok(())
    }

    pub fn get_setting(&self, key: &str) -> AppResult<Option<String>> {
        let conn = self.conn.lock().expect("db mutex poisoned");
        conn.query_row(
            "SELECT value FROM settings WHERE key = ?1",
            params![key],
            |r| r.get(0),
        )
        .optional()
        .map_err(AppError::from)
    }

    /// Example transactional batch insert that rolls back cleanly if any statement fails.
    pub fn insert_documents_atomic(&self, docs: &[DocumentMeta]) -> AppResult<()> {
        let mut conn = self.conn.lock().expect("db mutex poisoned");
        let tx = conn.transaction()?;
        for d in docs {
            if d.title.trim().is_empty() {
                return Err(AppError::Validation("document title is required".into()));
            }
            tx.execute(
                "INSERT INTO documents (id, workspace_id, folder_id, project_id, title, kind, content_path, is_private, starred)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![
                    d.id,
                    d.workspace_id,
                    d.folder_id,
                    d.project_id,
                    d.title.trim(),
                    d.kind,
                    d.content_path,
                    i32::from(d.is_private),
                    i32::from(d.starred),
                ],
            )?;
        }
        tx.commit()?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fs_ops::{atomic_write, resolve_safe_path};
    use std::fs;
    use std::path::PathBuf;

    fn sample_ws() -> Workspace {
        Workspace {
            id: "ws-1".into(),
            name: "LocalNote Studio".into(),
            root_path: "/tmp/localnote-test".into(),
        }
    }

    #[test]
    fn initializes_and_migrates_idempotently() {
        let db = Database::open_in_memory().unwrap();
        assert_eq!(db.schema_version().unwrap(), 6);
        db.run_migrations().unwrap();
        assert_eq!(db.schema_version().unwrap(), 6);
    }

    #[test]
    fn crud_and_settings_work() {
        let db = Database::open_in_memory().unwrap();
        db.create_workspace(&sample_ws()).unwrap();
        assert_eq!(db.list_workspaces().unwrap().len(), 1);

        db.create_folder(&Folder {
            id: "f-1".into(),
            workspace_id: "ws-1".into(),
            parent_id: None,
            name: "Inbox".into(),
        })
        .unwrap();

        db.create_project(&Project {
            id: "p-1".into(),
            workspace_id: "ws-1".into(),
            name: "Thesis".into(),
            description: "Qualitative study".into(),
            status: "active".into(),
            progress: 50,
        })
        .unwrap();

        let doc = DocumentMeta {
            id: "d-1".into(),
            workspace_id: "ws-1".into(),
            folder_id: Some("f-1".into()),
            project_id: Some("p-1".into()),
            title: "Chapter 3".into(),
            kind: "document".into(),
            content_path: "inbox/ch3.md".into(),
            is_private: true,
            starred: true,
        };
        db.upsert_document(&doc).unwrap();
        assert_eq!(db.get_document("d-1").unwrap(), doc);

        db.set_setting("theme", "dark").unwrap();
        assert_eq!(db.get_setting("theme").unwrap().as_deref(), Some("dark"));

        db.delete_document("d-1").unwrap();
        assert!(matches!(db.get_document("d-1"), Err(AppError::NotFound(_))));
    }

    #[test]
    fn transaction_rolls_back_on_invalid_item() {
        let db = Database::open_in_memory().unwrap();
        db.create_workspace(&sample_ws()).unwrap();

        let batch = vec![
            DocumentMeta {
                id: "d-good".into(),
                workspace_id: "ws-1".into(),
                folder_id: None,
                project_id: None,
                title: "Valid".into(),
                kind: "note".into(),
                content_path: "".into(),
                is_private: false,
                starred: false,
            },
            DocumentMeta {
                id: "d-bad".into(),
                workspace_id: "ws-1".into(),
                folder_id: None,
                project_id: None,
                title: "   ".into(),
                kind: "note".into(),
                content_path: "".into(),
                is_private: false,
                starred: false,
            },
        ];

        assert!(matches!(
            db.insert_documents_atomic(&batch),
            Err(AppError::Validation(_))
        ));
        assert!(matches!(db.get_document("d-good"), Err(AppError::NotFound(_))));
    }

    #[test]
    fn persists_across_reopen() {
        let path = PathBuf::from(format!("/tmp/localnote-persist-{}.sqlite", std::process::id()));
        let _ = fs::remove_file(&path);
        {
            let db = Database::open_file(&path).unwrap();
            db.create_workspace(&sample_ws()).unwrap();
            db.set_setting("model", "llama3.2:3b").unwrap();
        }
        {
            let db = Database::open_file(&path).unwrap();
            assert_eq!(db.list_workspaces().unwrap().len(), 1);
            assert_eq!(db.get_setting("model").unwrap().as_deref(), Some("llama3.2:3b"));
        }
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn safe_fs_blocks_traversal_and_writes_atomically() {
        let root = PathBuf::from(format!("/tmp/localnote-fs-{}", std::process::id()));
        assert!(resolve_safe_path(&root, Path::new("../etc/passwd")).is_err());
        assert!(resolve_safe_path(&root, Path::new("/etc/passwd")).is_err());
        let ok = resolve_safe_path(&root, Path::new("notes/hello.md")).unwrap();
        atomic_write(&ok, "# Hello").unwrap();
        assert_eq!(fs::read_to_string(&ok).unwrap(), "# Hello");
        let _ = fs::remove_dir_all(&root);
    }
}
