use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::error::AppResult;

const MIGRATION_006: &str = r#"
CREATE TABLE IF NOT EXISTS goals (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    category TEXT NOT NULL CHECK(category IN ('academic', 'course', 'roadmap', 'project', 'habit')),
    target_date TEXT,
    daily_target_hours REAL DEFAULT 1.0,
    min_consistency_pct REAL DEFAULT 75.0,
    enable_cart INTEGER DEFAULT 1,
    enable_attendance INTEGER DEFAULT 0,
    enable_time_log INTEGER DEFAULT 1,
    status TEXT DEFAULT 'active' CHECK(status IN ('active', 'paused', 'completed', 'archived')),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS goal_items (
    id TEXT PRIMARY KEY,
    goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    group_name TEXT,
    code TEXT,
    title TEXT NOT NULL,
    priority INTEGER DEFAULT 0,
    estimated_mins INTEGER DEFAULT 0,
    status TEXT DEFAULT 'not_started' CHECK(status IN ('not_started', 'in_progress', 'completed')),
    cart_concept INTEGER DEFAULT 0,
    cart_answer INTEGER DEFAULT 0,
    cart_revision INTEGER DEFAULT 0,
    cart_test INTEGER DEFAULT 0,
    resource_url TEXT,
    linked_note_id TEXT,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS goal_daily_logs (
    id TEXT PRIMARY KEY,
    goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    log_date TEXT NOT NULL,
    sub_label TEXT DEFAULT 'general',
    status TEXT CHECK(status IN ('done', 'missed', 'skipped')),
    actual_hours REAL DEFAULT 0,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS goal_reflections (
    id TEXT PRIMARY KEY,
    goal_id TEXT NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
    entry_type TEXT DEFAULT 'mistake' CHECK(entry_type IN ('mistake', 'error_fix', 'insight')),
    issue TEXT NOT NULL,
    root_cause TEXT,
    solution TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
"#;

pub fn migrate_goals(conn: &mut Connection) -> AppResult<()> {
    conn.execute_batch(MIGRATION_006)?;
    let exists: Option<i64> = conn
        .query_row(
            "SELECT version FROM schema_migrations WHERE version = 6",
            [],
            |row| row.get(0),
        )
        .optional()?;
    if exists.is_none() {
        conn.execute(
            "INSERT INTO schema_migrations (version, name) VALUES (?1, ?2)",
            params![6, "006_goals_ltm_cart"],
        )?;
    }
    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CartBreakdown {
    pub concept: i64,
    pub answer: i64,
    pub revision: i64,
    pub test: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GoalMonitorStats {
    pub goal_id: String,
    pub total_items: i64,
    pub completed_items: i64,
    pub completion_pct: f64,
    pub cart_breakdown: CartBreakdown,
    pub consistency_pct: f64,
    pub is_below_threshold: bool,
    pub recovery_count: i64,
    pub total_hours_logged: f64,
    pub remaining_estimated_hours: f64,
    pub pace_status: String,
}

pub fn compute_recovery_count(done: i64, missed: i64, min_pct: f64) -> i64 {
    let total = done + missed;
    if total <= 0 {
        return 0;
    }
    let ratio = min_pct / 100.0;
    if ratio >= 1.0 {
        return 0;
    }
    let current = (done as f64 / total as f64) * 100.0;
    if current >= min_pct {
        return 0;
    }
    let needed = ((ratio * total as f64 - done as f64) / (1.0 - ratio)).ceil();
    needed.max(0.0) as i64
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recovery_count_matches_threshold_math() {
        assert_eq!(compute_recovery_count(15, 5, 75.0), 0);
        assert_eq!(compute_recovery_count(12, 8, 75.0), 12);
        assert_eq!(compute_recovery_count(0, 0, 75.0), 0);
    }
}
