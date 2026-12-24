use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::error::AppResult;

pub const BLOCKED_SENSITIVE_SHEETS: &[&str] = &[
    "ARYAN PASS",
    "MOM PASS",
    "PAPA PASS",
    "KYC-ARYAN",
    "KYC-FAM",
    "BANKACCOUNT",
    "CONTACTS",
    "EDUCATION",
];

/// Returns true if an Excel sheet name matches any blocked sensitive sheet
/// (credentials, bank accounts, family KYC, contacts).
pub fn is_blocked_sheet(sheet_name: &str) -> bool {
    let norm = sheet_name.trim().to_ascii_uppercase();
    BLOCKED_SENSITIVE_SHEETS.iter().any(|b| norm == *b)
        || norm.contains("PASS")
        || norm.contains("PASSWORD")
        || norm.contains("KYC")
        || norm.contains("BANK")
}

/// Returns true if a column header looks like a secret/password field that must be redacted/skipped.
pub fn is_sensitive_column(header: &str) -> bool {
    let norm = header.trim().to_ascii_lowercase();
    norm.contains("pass")
        || norm.contains("secret")
        || norm.contains("token")
        || norm.contains("api_key")
        || norm.contains("credential")
}

/// Calculates consecutive classes needed to reach `min_threshold` percent (default 75%).
pub fn classes_needed_for_threshold(present: i64, total: i64, min_threshold: f64) -> i64 {
    if total <= 0 {
        return 0;
    }
    let ratio = min_threshold / 100.0;
    if ratio >= 1.0 {
        return 0;
    }
    let current = (present as f64 / total as f64) * 100.0;
    if current >= min_threshold {
        return 0;
    }
    let needed = ((ratio * total as f64 - present as f64) / (1.0 - ratio)).ceil();
    needed.max(0.0) as i64
}

const MIGRATION_005: &str = r#"
CREATE TABLE IF NOT EXISTS tracks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('academic', 'roadmap', 'course', 'skill')),
    target_date TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS track_items (
    id TEXT PRIMARY KEY,
    track_id TEXT NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
    phase_or_section TEXT,
    subject TEXT,
    code TEXT,
    title TEXT NOT NULL,
    duration_mins INTEGER DEFAULT 0,
    priority INTEGER DEFAULT 0,
    status TEXT DEFAULT 'not_started' CHECK(status IN ('not_started', 'in_progress', 'completed')),
    cart_concept INTEGER DEFAULT 0,
    cart_answer INTEGER DEFAULT 0,
    cart_revision INTEGER DEFAULT 0,
    cart_test INTEGER DEFAULT 0,
    resource_url TEXT,
    linked_note_id TEXT,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS attendance_subjects (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    semester TEXT,
    min_threshold REAL DEFAULT 75.0
);

CREATE TABLE IF NOT EXISTS attendance_logs (
    id TEXT PRIMARY KEY,
    subject_id TEXT NOT NULL REFERENCES attendance_subjects(id) ON DELETE CASCADE,
    log_date TEXT NOT NULL,
    slot TEXT,
    status TEXT NOT NULL CHECK(status IN ('present', 'absent', 'cancelled'))
);

CREATE TABLE IF NOT EXISTS daily_time_logs (
    id TEXT PRIMARY KEY,
    log_date TEXT NOT NULL,
    category TEXT NOT NULL,
    planned_hours REAL DEFAULT 0,
    actual_hours REAL DEFAULT 0,
    UNIQUE(log_date, category)
);

CREATE TABLE IF NOT EXISTS lab_machines (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    os TEXT,
    role TEXT CHECK(role IN ('attacker', 'target', 'vps', 'other')),
    hostname TEXT,
    ip_address TEXT,
    subnet TEXT,
    purpose TEXT,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS troubleshooting_logs (
    id TEXT PRIMARY KEY,
    context TEXT,
    error_summary TEXT NOT NULL,
    solution TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS backup_matrix (
    id TEXT PRIMARY KEY,
    storage_location TEXT NOT NULL,
    data_category TEXT NOT NULL,
    is_backed_up INTEGER DEFAULT 0,
    last_verified_at TEXT,
    UNIQUE(storage_location, data_category)
);

CREATE TABLE IF NOT EXISTS reflection_logs (
    id TEXT PRIMARY KEY,
    mistake TEXT NOT NULL,
    root_cause TEXT,
    corrective_action TEXT,
    period_tag TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS content_pipeline (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    purpose TEXT,
    source_url TEXT,
    stage TEXT DEFAULT 'idea' CHECK(stage IN ('idea', 'notes_done', 'recorded', 'published')),
    duration_mins INTEGER,
    remarks TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
"#;

pub fn migrate_monitoring(conn: &mut Connection) -> AppResult<()> {
    conn.execute_batch(MIGRATION_005)?;
    // Safely extend tasks with Eisenhower Matrix columns if absent.
    for col in [
        "ALTER TABLE tasks ADD COLUMN is_urgent INTEGER DEFAULT 0;",
        "ALTER TABLE tasks ADD COLUMN is_important INTEGER DEFAULT 0;",
    ] {
        let _ = conn.execute(col, []);
    }
    let exists: Option<i64> = conn
        .query_row(
            "SELECT version FROM schema_migrations WHERE version = 5",
            [],
            |row| row.get(0),
        )
        .optional()?;
    if exists.is_none() {
        conn.execute(
            "INSERT INTO schema_migrations (version, name) VALUES (?1, ?2)",
            params![5, "005_monitoring_systems"],
        )?;
    }
    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AttendanceSummary {
    pub subject_id: String,
    pub code: String,
    pub semester: Option<String>,
    pub min_threshold: f64,
    pub present: i64,
    pub absent: i64,
    pub total: i64,
    pub percentage: f64,
    pub classes_needed: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrackRecord {
    pub id: String,
    pub title: String,
    pub category: String,
    pub target_date: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrackItemRecord {
    pub id: String,
    pub track_id: String,
    pub phase_or_section: Option<String>,
    pub subject: Option<String>,
    pub code: Option<String>,
    pub title: String,
    pub duration_mins: i64,
    pub priority: i64,
    pub status: String,
    pub cart_concept: bool,
    pub cart_answer: bool,
    pub cart_revision: bool,
    pub cart_test: bool,
    pub resource_url: Option<String>,
    pub linked_note_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LabMachineRecord {
    pub id: String,
    pub name: String,
    pub os: Option<String>,
    pub role: String,
    pub hostname: Option<String>,
    pub ip_address: Option<String>,
    pub subnet: Option<String>,
    pub purpose: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TroubleshootingRecord {
    pub id: String,
    pub context: Option<String>,
    pub error_summary: String,
    pub solution: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupMatrixRecord {
    pub id: String,
    pub storage_location: String,
    pub data_category: String,
    pub is_backed_up: bool,
    pub last_verified_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DailyTimeLogRecord {
    pub id: String,
    pub log_date: String,
    pub category: String,
    pub planned_hours: f64,
    pub actual_hours: f64,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_all_sensitive_sheets_and_password_columns() {
        assert!(is_blocked_sheet("ARYAN PASS"));
        assert!(is_blocked_sheet("mom pass"));
        assert!(is_blocked_sheet("PAPA PASS"));
        assert!(is_blocked_sheet("KYC-Aryan"));
        assert!(is_blocked_sheet("KYC-Fam"));
        assert!(is_blocked_sheet("BankAccount"));
        assert!(is_blocked_sheet("CONTACTS"));
        assert!(is_blocked_sheet("Education"));
        assert!(!is_blocked_sheet("S4-TASK"));
        assert!(!is_blocked_sheet("SUBJECTS"));
        assert!(!is_blocked_sheet("TASKIMP"));

        assert!(is_sensitive_column("Root Password"));
        assert!(is_sensitive_column("api_key"));
        assert!(!is_sensitive_column("IP Address"));
        assert!(!is_sensitive_column("Hostname"));
    }

    #[test]
    fn calculates_classes_needed_for_75_percent() {
        assert_eq!(classes_needed_for_threshold(15, 20, 75.0), 0);
        assert_eq!(classes_needed_for_threshold(12, 20, 75.0), 12);
        assert_eq!(classes_needed_for_threshold(0, 0, 75.0), 0);
    }
}
