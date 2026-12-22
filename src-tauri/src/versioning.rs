use std::path::Path;

use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DocumentRevision {
    pub id: String,
    pub doc_id: String,
    pub rev_number: i64,
    pub checksum: String,
    pub content: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct DeletedDocumentRecord {
    pub id: String,
    pub doc_id: String,
    pub title: String,
    pub original_path: String,
    pub content: String,
}

pub const MIGRATION_003_VERSIONING: &str = r#"
CREATE TABLE IF NOT EXISTS document_revisions (
    id TEXT PRIMARY KEY,
    doc_id TEXT NOT NULL,
    rev_number INTEGER NOT NULL,
    checksum TEXT NOT NULL,
    content TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT 'save',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS deleted_documents (
    id TEXT PRIMARY KEY,
    doc_id TEXT NOT NULL,
    title TEXT NOT NULL,
    original_path TEXT NOT NULL,
    content TEXT NOT NULL,
    deleted_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_revisions_doc ON document_revisions(doc_id, rev_number DESC);
"#;

/// Deterministic 64-bit FNV-1a checksum (stable across Rust versions & platforms).
pub fn content_checksum(content: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in content.as_bytes() {
        hash ^= *byte as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{hash:016x}")
}

pub fn migrate_versioning(conn: &mut Connection) -> AppResult<()> {
    let tx = conn.transaction()?;
    tx.execute_batch(MIGRATION_003_VERSIONING)?;
    let exists: Option<i64> = tx
        .query_row(
            "SELECT version FROM schema_migrations WHERE version = 3",
            [],
            |r| r.get(0),
        )
        .optional()?;
    if exists.is_none() {
        tx.execute(
            "INSERT INTO schema_migrations (version, name) VALUES (?1, ?2)",
            params![3, "003_versioning_and_recovery"],
        )?;
    }
    tx.commit()?;
    Ok(())
}

/// Records a new revision only when the content checksum differs from the latest revision.
pub fn record_revision(
    conn: &Connection,
    doc_id: &str,
    content: &str,
    reason: &str,
) -> AppResult<Option<DocumentRevision>> {
    let checksum = content_checksum(content);
    let latest: Option<(i64, String)> = conn
        .query_row(
            "SELECT rev_number, checksum FROM document_revisions
             WHERE doc_id = ?1 ORDER BY rev_number DESC LIMIT 1",
            params![doc_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?;

    if let Some((_, ref prev_checksum)) = latest {
        if prev_checksum == &checksum {
            return Ok(None); // Skip duplicate revision
        }
    }

    let rev_number = latest.map(|(n, _)| n + 1).unwrap_or(1);
    let id = format!("{doc_id}-r{rev_number}");
    conn.execute(
        "INSERT INTO document_revisions (id, doc_id, rev_number, checksum, content, reason)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![id, doc_id, rev_number, checksum, content, reason],
    )?;

    Ok(Some(DocumentRevision {
        id,
        doc_id: doc_id.into(),
        rev_number,
        checksum,
        content: content.into(),
        reason: reason.into(),
    }))
}

pub fn list_revisions(conn: &Connection, doc_id: &str) -> AppResult<Vec<DocumentRevision>> {
    let mut stmt = conn.prepare(
        "SELECT id, doc_id, rev_number, checksum, content, reason
         FROM document_revisions WHERE doc_id = ?1 ORDER BY rev_number DESC",
    )?;
    let rows = stmt.query_map(params![doc_id], |r| {
        Ok(DocumentRevision {
            id: r.get(0)?,
            doc_id: r.get(1)?,
            rev_number: r.get(2)?,
            checksum: r.get(3)?,
            content: r.get(4)?,
            reason: r.get(5)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

/// Restores a previous revision while preserving `current_content` first.
/// Verifies `target_rev` exists before writing any snapshot so failed restores never pollute history.
pub fn restore_revision(
    conn: &Connection,
    doc_id: &str,
    target_rev: i64,
    current_content: &str,
) -> AppResult<String> {
    let target: Option<String> = conn
        .query_row(
            "SELECT content FROM document_revisions WHERE doc_id = ?1 AND rev_number = ?2",
            params![doc_id, target_rev],
            |r| r.get(0),
        )
        .optional()?;
    let restored = target.ok_or_else(|| {
        AppError::NotFound(format!("revision {target_rev} for document {doc_id}"))
    })?;
    let _ = record_revision(conn, doc_id, current_content, "pre-restore-snapshot")?;
    let _ = record_revision(conn, doc_id, &restored, "restore")?;
    Ok(restored)
}

/// Saves a recoverable deletion record so deleted documents are never immediately lost.
pub fn record_deleted_document(
    conn: &Connection,
    record: &DeletedDocumentRecord,
) -> AppResult<()> {
    conn.execute(
        "INSERT INTO deleted_documents (id, doc_id, title, original_path, content)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            record.id,
            record.doc_id,
            record.title,
            record.original_path,
            record.content
        ],
    )?;
    Ok(())
}

/// Creates a consistent live SQLite backup via `VACUUM INTO`.
pub fn backup_sqlite(conn: &Connection, dest: &Path) -> AppResult<()> {
    if !dest.is_absolute() {
        return Err(AppError::UnsafePath("backup destination must be an absolute path".into()));
    }
    if dest.exists() {
        return Err(AppError::Validation("backup destination already exists".into()));
    }
    if let Some(parent) = dest.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let path_str = dest
        .to_str()
        .ok_or_else(|| AppError::UnsafePath("invalid backup path".into()))?;
    conn.execute("VACUUM INTO ?1", params![path_str])?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::MIGRATION_001;
    use std::fs;
    use std::path::PathBuf;

    #[test]
    fn versioning_dedup_restore_recovery_and_backup() {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(MIGRATION_001).unwrap();
        migrate_versioning(&mut conn).unwrap();
        migrate_versioning(&mut conn).unwrap(); // idempotent

        // Revision creation & deduplication
        let r1 = record_revision(&conn, "ch3", "v1 content", "save").unwrap();
        assert!(r1.is_some());
        let dup = record_revision(&conn, "ch3", "v1 content", "save").unwrap();
        assert!(dup.is_none());
        let r2 = record_revision(&conn, "ch3", "v2 content", "save").unwrap();
        assert_eq!(r2.unwrap().rev_number, 2);

        // Restore preserves current content first
        let restored = restore_revision(&conn, "ch3", 1, "v2 content").unwrap();
        assert_eq!(restored, "v1 content");
        assert!(list_revisions(&conn, "ch3").unwrap().len() >= 3);

        // Recoverable deletion record
        record_deleted_document(
            &conn,
            &DeletedDocumentRecord {
                id: "del-1".into(),
                doc_id: "ch3".into(),
                title: "Chapter 3".into(),
                original_path: "thesis/ch3.md".into(),
                content: "v1 content".into(),
            },
        )
        .unwrap();

        // Live SQLite backup & integrity check
        let backup_path = PathBuf::from(format!("/tmp/localnote-backup-{}.sqlite", std::process::id()));
        let _ = fs::remove_file(&backup_path);
        backup_sqlite(&conn, &backup_path).unwrap();
        let bconn = Connection::open(&backup_path).unwrap();
        let check: String = bconn.query_row("PRAGMA integrity_check", [], |r| r.get(0)).unwrap();
        assert_eq!(check, "ok");
        let _ = fs::remove_file(&backup_path);
    }
}
