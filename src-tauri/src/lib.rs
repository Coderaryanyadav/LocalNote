pub mod action_queue;
pub mod context_engine;
pub mod db;
pub mod error;
pub mod fs_ops;
pub mod importer;
pub mod productivity;
pub mod search_graph;
pub mod services;
pub mod versioning;

pub use action_queue::{ActionSafetyQueue, ActionStatus, AuditEntry, PendingAiAction};
pub use context_engine::{
    AssembledContext, ContextEngine, ContextEvent, ContextEventKind, IndexedDocument, LiveContext,
    MemoryEntry,
};
pub use db::{Database, DocumentMeta, Folder, Project, Workspace};
pub use error::{AppError, AppResult, ErrorPayload};
pub use importer::{import_markdown_folder, ImportReport};
pub use productivity::{
    create_event, create_task, list_events, list_tasks, migrate_productivity, toggle_task,
    CalendarEventRecord, TaskRecord,
};
pub use search_graph::{EdgeOrigin, GraphEdge, SearchAndGraph, SearchDoc, SearchHit};
pub use services::{SyncStatus, WorkspaceService};
pub use versioning::{
    backup_sqlite, content_checksum, list_revisions, migrate_versioning, record_deleted_document,
    record_revision, restore_revision, DeletedDocumentRecord, DocumentRevision,
};
