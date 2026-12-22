use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

fn default_category() -> String {
    "internal".into()
}

fn default_status() -> String {
    "todo".into()
}

fn default_recurrence() -> String {
    "none".into()
}

fn default_attachments() -> String {
    "[]".into()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct TaskRecord {
    pub id: String,
    pub workspace_id: String,
    pub project_id: Option<String>,
    pub doc_id: Option<String>,
    pub title: String,
    #[serde(default)]
    pub description: String,
    pub priority: String,
    pub due_date: Option<String>,
    #[serde(default)]
    pub start_time: Option<String>,
    #[serde(default)]
    pub end_time: Option<String>,
    #[serde(default)]
    pub all_day: bool,
    #[serde(default)]
    pub assignee: String,
    #[serde(default = "default_category")]
    pub category: String,
    #[serde(default = "default_status")]
    pub status: String,
    #[serde(default)]
    pub reminder: Option<String>,
    #[serde(default = "default_recurrence")]
    pub recurrence: String,
    #[serde(default = "default_attachments")]
    pub attachments: String,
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

const TASK_EXTRA_COLUMNS: &[(&str, &str)] = &[
    ("description", "TEXT NOT NULL DEFAULT ''"),
    ("start_time", "TEXT"),
    ("end_time", "TEXT"),
    ("all_day", "INTEGER NOT NULL DEFAULT 0"),
    ("assignee", "TEXT NOT NULL DEFAULT ''"),
    ("category", "TEXT NOT NULL DEFAULT 'internal'"),
    ("status", "TEXT NOT NULL DEFAULT 'todo'"),
    ("reminder", "TEXT"),
    ("recurrence", "TEXT NOT NULL DEFAULT 'none'"),
    ("attachments", "TEXT NOT NULL DEFAULT '[]'"),
];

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

    // Non-destructive, idempotent Migration 004 for unified legal calendar & tasks.
    let mut existing_cols = Vec::new();
    {
        let mut stmt = tx.prepare("PRAGMA table_info(tasks)")?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(1))?;
        for col in rows {
            existing_cols.push(col?);
        }
    }
    for (col_name, col_def) in TASK_EXTRA_COLUMNS {
        if !existing_cols.iter().any(|c| c == col_name) {
            tx.execute_batch(&format!("ALTER TABLE tasks ADD COLUMN {col_name} {col_def};"))?;
        }
    }
    // Backfill status for any pre-existing completed tasks.
    tx.execute(
        "UPDATE tasks SET status = 'done' WHERE done = 1 AND status != 'done'",
        [],
    )?;

    let v4_exists: Option<i64> = tx
        .query_row(
            "SELECT version FROM schema_migrations WHERE version = 4",
            [],
            |r| r.get(0),
        )
        .optional()?;
    if v4_exists.is_none() {
        tx.execute(
            "INSERT INTO schema_migrations (version, name) VALUES (?1, ?2)",
            params![4, "004_unified_calendar_tasks"],
        )?;
    }
    tx.commit()?;
    Ok(())
}

fn validate_priority(priority: &str) -> AppResult<&str> {
    match priority {
        "high" | "medium" | "low" => Ok(priority),
        other => Err(AppError::Validation(format!(
            "invalid priority '{other}', expected high, medium, or low"
        ))),
    }
}

fn validate_status(status: &str) -> AppResult<&str> {
    match status {
        "todo" | "in_progress" | "waiting" | "done" => Ok(status),
        _ => Ok("todo"),
    }
}

pub fn create_task(conn: &Connection, task: &TaskRecord) -> AppResult<()> {
    if task.title.trim().is_empty() {
        return Err(AppError::Validation("task title is required".into()));
    }
    if task.id.trim().is_empty() {
        return Err(AppError::Validation("task id is required".into()));
    }
    let priority = validate_priority(task.priority.as_str())?;
    let status = if task.done {
        "done"
    } else {
        validate_status(task.status.as_str())?
    };
    let done = task.done || status == "done";

    conn.execute(
        "INSERT INTO tasks (
            id, workspace_id, project_id, doc_id, title, description,
            priority, due_date, start_time, end_time, all_day,
            assignee, category, status, reminder, recurrence, attachments, done
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
        params![
            task.id.trim(),
            task.workspace_id,
            task.project_id,
            task.doc_id,
            task.title.trim(),
            task.description,
            priority,
            task.due_date,
            task.start_time,
            task.end_time,
            i32::from(task.all_day),
            task.assignee.trim(),
            if task.category.trim().is_empty() { "internal" } else { task.category.trim() },
            status,
            task.reminder,
            if task.recurrence.trim().is_empty() { "none" } else { task.recurrence.trim() },
            if task.attachments.trim().is_empty() { "[]" } else { task.attachments.trim() },
            i32::from(done),
        ],
    )?;
    Ok(())
}

pub fn update_task(conn: &Connection, task: &TaskRecord) -> AppResult<()> {
    if task.title.trim().is_empty() {
        return Err(AppError::Validation("task title is required".into()));
    }
    let priority = validate_priority(task.priority.as_str())?;
    let status = if task.done && task.status != "done" {
        "done"
    } else {
        validate_status(task.status.as_str())?
    };
    let done = status == "done" || task.done;

    let affected = conn.execute(
        "UPDATE tasks SET
            project_id = ?2,
            doc_id = ?3,
            title = ?4,
            description = ?5,
            priority = ?6,
            due_date = ?7,
            start_time = ?8,
            end_time = ?9,
            all_day = ?10,
            assignee = ?11,
            category = ?12,
            status = ?13,
            reminder = ?14,
            recurrence = ?15,
            attachments = ?16,
            done = ?17,
            updated_at = datetime('now')
         WHERE id = ?1",
        params![
            task.id,
            task.project_id,
            task.doc_id,
            task.title.trim(),
            task.description,
            priority,
            task.due_date,
            task.start_time,
            task.end_time,
            i32::from(task.all_day),
            task.assignee.trim(),
            if task.category.trim().is_empty() { "internal" } else { task.category.trim() },
            status,
            task.reminder,
            if task.recurrence.trim().is_empty() { "none" } else { task.recurrence.trim() },
            if task.attachments.trim().is_empty() { "[]" } else { task.attachments.trim() },
            i32::from(done),
        ],
    )?;
    if affected == 0 {
        return Err(AppError::NotFound(format!("task {}", task.id)));
    }
    Ok(())
}

pub fn delete_task(conn: &Connection, id: &str) -> AppResult<()> {
    let affected = conn.execute("DELETE FROM tasks WHERE id = ?1", params![id])?;
    if affected == 0 {
        return Err(AppError::NotFound(format!("task {id}")));
    }
    Ok(())
}

pub fn list_tasks(conn: &Connection, workspace_id: &str) -> AppResult<Vec<TaskRecord>> {
    let mut stmt = conn.prepare(
        "SELECT
            id, workspace_id, project_id, doc_id, title, description,
            priority, due_date, start_time, end_time, all_day,
            assignee, category, status, reminder, recurrence, attachments, done
         FROM tasks
         WHERE workspace_id = ?1
         ORDER BY done ASC, due_date IS NULL ASC, due_date ASC, start_time ASC, updated_at DESC",
    )?;
    let rows = stmt.query_map(params![workspace_id], |r| {
        Ok(TaskRecord {
            id: r.get(0)?,
            workspace_id: r.get(1)?,
            project_id: r.get(2)?,
            doc_id: r.get(3)?,
            title: r.get(4)?,
            description: r.get::<_, Option<String>>(5)?.unwrap_or_default(),
            priority: r.get(6)?,
            due_date: r.get(7)?,
            start_time: r.get(8)?,
            end_time: r.get(9)?,
            all_day: r.get::<_, i32>(10)? != 0,
            assignee: r.get::<_, Option<String>>(11)?.unwrap_or_default(),
            category: r.get::<_, Option<String>>(12)?.unwrap_or_else(default_category),
            status: r.get::<_, Option<String>>(13)?.unwrap_or_else(default_status),
            reminder: r.get(14)?,
            recurrence: r.get::<_, Option<String>>(15)?.unwrap_or_else(default_recurrence),
            attachments: r.get::<_, Option<String>>(16)?.unwrap_or_else(default_attachments),
            done: r.get::<_, i32>(17)? != 0,
        })
    })?;
    rows.collect::<Result<Vec<_>, _>>().map_err(AppError::from)
}

pub fn toggle_task(conn: &Connection, id: &str) -> AppResult<bool> {
    let affected = conn.execute(
        "UPDATE tasks SET
            done = CASE WHEN done = 0 THEN 1 ELSE 0 END,
            status = CASE WHEN done = 0 THEN 'done' ELSE 'todo' END,
            updated_at = datetime('now')
         WHERE id = ?1",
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
    let iso = ev.start_iso.trim();
    if iso.len() < 10
        || iso.as_bytes().get(4) != Some(&b'-')
        || iso.as_bytes().get(7) != Some(&b'-')
    {
        return Err(AppError::Validation(
            "event start_iso must begin with YYYY-MM-DD".into(),
        ));
    }
    conn.execute(
        "INSERT INTO calendar_events (id, workspace_id, title, start_iso, kind)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![ev.id, ev.workspace_id, ev.title.trim(), iso, ev.kind],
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

    fn sample_task(id: &str, title: &str) -> TaskRecord {
        TaskRecord {
            id: id.into(),
            workspace_id: "ws-1".into(),
            project_id: None,
            doc_id: None,
            title: title.into(),
            description: "Prepare affidavit".into(),
            priority: "high".into(),
            due_date: Some("2026-12-22".into()),
            start_time: Some("10:00".into()),
            end_time: Some("11:00".into()),
            all_day: false,
            assignee: "Adv. Rao".into(),
            category: "hearing".into(),
            status: "todo".into(),
            reminder: Some("1h".into()),
            recurrence: "none".into(),
            attachments: "[]".into(),
            done: false,
        }
    }

    #[test]
    fn tasks_and_calendar_crud_and_validation() {
        let mut conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();
        conn.execute_batch(MIGRATION_001).unwrap();
        migrate_productivity(&mut conn).unwrap();
        migrate_productivity(&mut conn).unwrap(); // idempotent

        conn.execute(
            "INSERT INTO workspaces (id, name, root_path) VALUES ('ws-1', 'Legal', '/tmp/s')",
            [],
        )
        .unwrap();

        let bad = sample_task("t-bad", "  ");
        assert!(matches!(create_task(&conn, &bad), Err(AppError::Validation(_))));

        let mut task = sample_task("t-1", "High Court Hearing");
        create_task(&conn, &task).unwrap();
        let fetched = list_tasks(&conn, "ws-1").unwrap();
        assert_eq!(fetched.len(), 1);
        assert_eq!(fetched[0].category, "hearing");
        assert_eq!(fetched[0].assignee, "Adv. Rao");
        assert_eq!(fetched[0].start_time.as_deref(), Some("10:00"));

        // Reschedule via update_task
        task.due_date = Some("2026-12-24".into());
        task.start_time = Some("14:30".into());
        task.end_time = Some("15:30".into());
        task.status = "in_progress".into();
        update_task(&conn, &task).unwrap();
        let updated = list_tasks(&conn, "ws-1").unwrap();
        assert_eq!(updated[0].due_date.as_deref(), Some("2026-12-24"));
        assert_eq!(updated[0].start_time.as_deref(), Some("14:30"));
        assert_eq!(updated[0].status, "in_progress");

        // Toggle done syncs status
        assert!(toggle_task(&conn, "t-1").unwrap());
        assert_eq!(list_tasks(&conn, "ws-1").unwrap()[0].status, "done");

        // Delete
        delete_task(&conn, "t-1").unwrap();
        assert!(list_tasks(&conn, "ws-1").unwrap().is_empty());

        let ev = CalendarEventRecord {
            id: "ev-1".into(),
            workspace_id: "ws-1".into(),
            title: "Client consultation".into(),
            start_iso: "2026-12-22T15:00:00".into(),
            kind: "meeting".into(),
        };
        create_event(&conn, &ev).unwrap();
        assert_eq!(list_events(&conn, "ws-1").unwrap().len(), 1);
    }
}
