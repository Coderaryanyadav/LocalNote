use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct TaskRecord {
    pub id: String,
    pub workspace_id: String,
    pub project_id: Option<String>,
    pub doc_id: Option<String>,
    pub title: String,
    pub priority: String,
    pub due_date: Option<String>,
    pub done: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct CalendarEventRecord {
    pub id: String,
    pub workspace_id: String,
    pub title: String,
    pub start_iso: String,
    pub kind: String,
}

pub const MIGRATION_002_PRODUCTIVITY: &str = r#"
CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    doc_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high','medium','low')),
    due_date TEXT,
    done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0,1)),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS calendar_events (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    start_iso TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'focus' CHECK (kind IN ('meeting','focus','deadline')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tasks_workspace ON tasks(workspace_id);
CREATE INDEX IF NOT EXISTS idx_events_workspace ON calendar_events(workspace_id);
"#;

pub fn migrate_productivity(conn: &mut Connection) -> AppResult<()> {
    let tx = conn.transaction()?;
    tx.execute_batch(MIGRATION_002_PRODUCTIVITY)?;
    let exists: Option<i64> = tx
        .query_row(
            "SELECT version FROM schema_migrations WHERE version = 2",
            [],
            |r| r.get(0),
        )
        .optional()?;
    if exists.is_none() {
        tx.execute(
            "INSERT INTO schema_migrations (version, name) VALUES (?1, ?2)",
            params![2, "002_productivity"],
        )?;
    }
    tx.commit()?;
    Ok(())
}

pub fn create_task(conn: &Connection, task: &TaskRecord) -> AppResult<()> {
    if task.title.trim().is_empty() {
        return Err(AppError::Validation("task title is required".into()));
    }
    conn.execute(
        "INSERT INTO tasks (id, workspace_id, project_id, doc_id, title, priority, due_date, done)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            task.id,
            task.workspace_id,
            task.project_id,
            task.doc_id,
            task.title.trim(),
            task.priority,
            task.due_date,
            i32::from(task.done),
        ],
    )?;
    Ok(())
}

pub fn list_tasks(conn: &Connection, workspace_id: &str) -> AppResult<Vec<TaskRecord>> {
    let mut stmt = conn.prepare(
        "SELECT id, workspace_id, project_id, doc_id, title, priority, due_date, done
         FROM tasks WHERE workspace_id = ?1 ORDER BY done ASC, updated_at DESC",
    )?;
    let rows = stmt.query_map(params![workspace_id], |r| {
        Ok(TaskRecord {
            id: r.get(0)?,
            workspace_id: r.get(1)?,
            project_id: r.get(2)?,
            doc_id: r.get(3)?,
            title: r.get(4)?,
            priority: r.get(5)?,
            due_date: r.get(6)?,
            done: r.get::<_, i32>(7)? != 0,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

pub fn toggle_task(conn: &Connection, id: &str) -> AppResult<bool> {
    let affected = conn.execute(
        "UPDATE tasks SET done = CASE WHEN done = 0 THEN 1 ELSE 0 END, updated_at = datetime('now') WHERE id = ?1",
        params![id],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound(format!("task {id}")));
    }
    let done: i32 = conn.query_row("SELECT done FROM tasks WHERE id = ?1", params![id], |r| {
        r.get(0)
    })?;
    Ok(done != 0)
}

pub fn create_event(conn: &Connection, ev: &CalendarEventRecord) -> AppResult<()> {
    if ev.title.trim().is_empty() {
        return Err(AppError::Validation("event title is required".into()));
    }
    conn.execute(
        "INSERT INTO calendar_events (id, workspace_id, title, start_iso, kind)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![ev.id, ev.workspace_id, ev.title.trim(), ev.start_iso, ev.kind],
    )?;
    Ok(())
}

pub fn list_events(conn: &Connection, workspace_id: &str) -> AppResult<Vec<CalendarEventRecord>> {
    let mut stmt = conn.prepare(
        "SELECT id, workspace_id, title, start_iso, kind
         FROM calendar_events WHERE workspace_id = ?1 ORDER BY start_iso ASC",
    )?;
    let rows = stmt.query_map(params![workspace_id], |r| {
        Ok(CalendarEventRecord {
            id: r.get(0)?,
            workspace_id: r.get(1)?,
            title: r.get(2)?,
            start_iso: r.get(3)?,
            kind: r.get(4)?,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::MIGRATION_001;

    #[test]
    fn tasks_and_calendar_crud_and_validation() {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();
        conn.execute_batch(MIGRATION_001).unwrap();
        migrate_productivity(&mut conn).unwrap();
        migrate_productivity(&mut conn).unwrap(); // idempotent

        conn.execute(
            "INSERT INTO workspaces (id, name, root_path) VALUES ('ws-1', 'Study', '/tmp/s')",
            [],
        )
        .unwrap();

        let bad = TaskRecord {
            id: "t-bad".into(),
            workspace_id: "ws-1".into(),
            project_id: None,
            doc_id: None,
            title: "  ".into(),
            priority: "high".into(),
            due_date: None,
            done: false,
        };
        assert!(matches!(create_task(&conn, &bad), Err(AppError::Validation(_))));

        let task = TaskRecord {
            id: "t-1".into(),
            workspace_id: "ws-1".into(),
            project_id: None,
            doc_id: None,
            title: "Finish Chapter 3".into(),
            priority: "high".into(),
            due_date: Some("2026-12-22".into()),
            done: false,
        };
        create_task(&conn, &task).unwrap();
        assert_eq!(list_tasks(&conn, "ws-1").unwrap().len(), 1);
        assert!(toggle_task(&conn, "t-1").unwrap());

        let ev = CalendarEventRecord {
            id: "ev-1".into(),
            workspace_id: "ws-1".into(),
            title: "Advisor review".into(),
            start_iso: "2026-12-22T15:00:00".into(),
            kind: "meeting".into(),
        };
        create_event(&conn, &ev).unwrap();
        assert_eq!(list_events(&conn, "ws-1").unwrap().len(), 1);
    }
}
