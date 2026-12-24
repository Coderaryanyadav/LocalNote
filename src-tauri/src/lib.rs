pub mod action_queue;
pub mod context_engine;
pub mod db;
pub mod error;
pub mod fs_ops;
pub mod goals;
pub mod importer;
pub mod monitoring;
pub mod obsidian_compat;
pub mod productivity;
pub mod search_graph;
pub mod services;
pub mod vault_indexer;
pub mod versioning;
pub mod watcher;

pub use action_queue::{ActionSafetyQueue, ActionStatus, AuditEntry, PendingAiAction};
pub use context_engine::{
    AssembledContext, ContextEngine, ContextEvent, ContextEventKind, IndexedDocument, LiveContext,
    MemoryEntry,
};
pub use db::{Database, DocumentMeta, Folder, Project, Workspace};
pub use error::{AppError, AppResult, ErrorPayload};
pub use goals::{compute_recovery_count, migrate_goals, CartBreakdown, GoalMonitorStats};
pub use importer::{import_markdown_folder, ImportReport};
pub use monitoring::{
    classes_needed_for_threshold, is_blocked_sheet, is_sensitive_column, migrate_monitoring,
    AttendanceSummary, BackupMatrixRecord, DailyTimeLogRecord, LabMachineRecord, TrackItemRecord,
    TrackRecord, TroubleshootingRecord,
};
pub use obsidian_compat::{ensure_obsidian_layout, read_obsidian_app_config, set_attachment_folder};
pub use productivity::{
    create_event, create_task, delete_task, list_events, list_tasks, migrate_productivity,
    toggle_task, update_task, CalendarEventRecord, TaskRecord,
};
pub use search_graph::{EdgeOrigin, GraphEdge, SearchAndGraph, SearchDoc, SearchHit};
pub use services::{SyncStatus, WorkspaceService};
pub use vault_indexer::{rebuild_vault_index, VaultScanReport};
pub use versioning::{
    backup_sqlite, content_checksum, list_revisions, migrate_versioning, record_deleted_document,
    record_revision, restore_revision, DeletedDocumentRecord, DocumentRevision,
};
pub use watcher::VaultWatcher;
