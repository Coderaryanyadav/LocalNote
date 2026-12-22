use std::path::Path;

use serde::Serialize;
use tauri::State;

use localnote_backend::{
    backup_sqlite, create_event as db_create_event, create_task as db_create_task,
    import_markdown_folder as fs_import_markdown_folder, list_events as db_list_events,
    list_revisions as db_list_revisions, list_tasks as db_list_tasks,
    restore_revision as db_restore_revision, toggle_task as db_toggle_task,
    CalendarEventRecord, Database, DocumentMeta, DocumentRevision, ErrorPayload, Folder,
    ImportReport, Project, SyncStatus, TaskRecord, Workspace, WorkspaceService,
};

pub struct AppState {
    pub db: Database,
}

#[derive(Debug, Serialize)]
pub struct HealthResponse {
    pub status: &'static str,
    pub runtime: &'static str,
    pub version: &'static str,
}

#[derive(Debug, Serialize)]
pub struct DbInfoResponse {
    pub schema_version: i64,
    pub workspace_count: usize,
}

fn map_err(err: localnote_backend::AppError) -> ErrorPayload {
    ErrorPayload::from(&err)
}

#[tauri::command]
pub fn health_check() -> HealthResponse {
    HealthResponse {
        status: "ok",
        runtime: "tauri-v2",
        version: env!("CARGO_PKG_VERSION"),
    }
}

#[tauri::command]
pub fn db_info(state: State<'_, AppState>) -> Result<DbInfoResponse, ErrorPayload> {
    let schema_version = state.db.schema_version().map_err(map_err)?;
    let workspace_count = state.db.list_workspaces().map_err(map_err)?.len();
    Ok(DbInfoResponse {
        schema_version,
        workspace_count,
    })
}

#[tauri::command]
pub fn list_workspaces(state: State<'_, AppState>) -> Result<Vec<Workspace>, ErrorPayload> {
    let svc = WorkspaceService { db: &state.db };
    svc.list().map_err(map_err)
}

#[tauri::command]
pub fn create_workspace(
    state: State<'_, AppState>,
    id: String,
    name: String,
    root_path: String,
) -> Result<Workspace, ErrorPayload> {
    let svc = WorkspaceService { db: &state.db };
    svc.create(&id, &name, Path::new(&root_path))
        .map_err(map_err)
}

fn resolve_workspace_root(db: &Database, workspace_id: &str) -> Result<String, ErrorPayload> {
    let workspaces = db.list_workspaces().map_err(map_err)?;
    workspaces
        .into_iter()
        .find(|w| w.id == workspace_id)
        .map(|w| w.root_path)
        .ok_or_else(|| ErrorPayload {
            code: "NOT_FOUND",
            message: format!("workspace not found: {workspace_id}"),
        })
}

#[tauri::command]
pub fn create_document(
    state: State<'_, AppState>,
    meta: DocumentMeta,
    markdown: String,
) -> Result<DocumentMeta, ErrorPayload> {
    let root = resolve_workspace_root(&state.db, &meta.workspace_id)?;
    let svc = WorkspaceService { db: &state.db };
    svc.create_document(Path::new(&root), &meta, &markdown)
        .map_err(map_err)
}

#[tauri::command]
pub fn read_document(
    state: State<'_, AppState>,
    id: String,
) -> Result<(DocumentMeta, String), ErrorPayload> {
    let meta = state.db.get_document(&id).map_err(map_err)?;
    let root = resolve_workspace_root(&state.db, &meta.workspace_id)?;
    let svc = WorkspaceService { db: &state.db };
    svc.read_document(Path::new(&root), &id).map_err(map_err)
}

#[tauri::command]
pub fn update_document(
    state: State<'_, AppState>,
    id: String,
    markdown: String,
) -> Result<DocumentMeta, ErrorPayload> {
    let meta = state.db.get_document(&id).map_err(map_err)?;
    let root = resolve_workspace_root(&state.db, &meta.workspace_id)?;
    let svc = WorkspaceService { db: &state.db };
    svc.update_document(Path::new(&root), &id, &markdown)
        .map_err(map_err)
}

#[tauri::command]
pub fn delete_document(state: State<'_, AppState>, id: String) -> Result<(), ErrorPayload> {
    let meta = state.db.get_document(&id).map_err(map_err)?;
    let root = resolve_workspace_root(&state.db, &meta.workspace_id)?;
    let svc = WorkspaceService { db: &state.db };
    svc.delete_document(Path::new(&root), &id).map_err(map_err)
}

#[tauri::command]
pub fn check_sync_status(
    state: State<'_, AppState>,
    id: String,
    expected_content: String,
) -> Result<String, ErrorPayload> {
    let meta = state.db.get_document(&id).map_err(map_err)?;
    let root = resolve_workspace_root(&state.db, &meta.workspace_id)?;
    let svc = WorkspaceService { db: &state.db };
    let status = svc
        .check_sync_status(Path::new(&root), &id, &expected_content)
        .map_err(map_err)?;
    Ok(match status {
        SyncStatus::InSync => "InSync",
        SyncStatus::ExternallyModified => "ExternallyModified",
        SyncStatus::MissingOnDisk => "MissingOnDisk",
    }
    .to_string())
}

#[tauri::command]
pub fn db_integrity_check(state: State<'_, AppState>) -> Result<String, ErrorPayload> {
    state.db.integrity_check().map_err(map_err)
}

#[tauri::command]
pub fn list_tasks(
    state: State<'_, AppState>,
    workspace_id: String,
) -> Result<Vec<TaskRecord>, ErrorPayload> {
    state
        .db
        .with_conn(|conn| db_list_tasks(conn, &workspace_id))
        .map_err(map_err)
}

#[tauri::command]
pub fn create_task(state: State<'_, AppState>, task: TaskRecord) -> Result<(), ErrorPayload> {
    state
        .db
        .with_conn(|conn| db_create_task(conn, &task))
        .map_err(map_err)
}

#[tauri::command]
pub fn toggle_task(state: State<'_, AppState>, id: String) -> Result<bool, ErrorPayload> {
    state
        .db
        .with_conn(|conn| db_toggle_task(conn, &id))
        .map_err(map_err)
}

#[tauri::command]
pub fn list_events(
    state: State<'_, AppState>,
    workspace_id: String,
) -> Result<Vec<CalendarEventRecord>, ErrorPayload> {
    state
        .db
        .with_conn(|conn| db_list_events(conn, &workspace_id))
        .map_err(map_err)
}

#[tauri::command]
pub fn create_event(
    state: State<'_, AppState>,
    event: CalendarEventRecord,
) -> Result<(), ErrorPayload> {
    state
        .db
        .with_conn(|conn| db_create_event(conn, &event))
        .map_err(map_err)
}

#[tauri::command]
pub fn list_revisions(
    state: State<'_, AppState>,
    doc_id: String,
) -> Result<Vec<DocumentRevision>, ErrorPayload> {
    state
        .db
        .with_conn(|conn| db_list_revisions(conn, &doc_id))
        .map_err(map_err)
}

#[tauri::command]
pub fn restore_revision(
    state: State<'_, AppState>,
    doc_id: String,
    target_rev: i64,
    current_content: String,
) -> Result<String, ErrorPayload> {
    state
        .db
        .with_conn(|conn| db_restore_revision(conn, &doc_id, target_rev, &current_content))
        .map_err(map_err)
}

#[tauri::command]
pub fn backup_database(
    state: State<'_, AppState>,
    dest_path: String,
) -> Result<(), ErrorPayload> {
    state
        .db
        .with_conn(|conn| backup_sqlite(conn, Path::new(&dest_path)))
        .map_err(map_err)
}

#[tauri::command]
pub fn list_folders(
    state: State<'_, AppState>,
    workspace_id: String,
) -> Result<Vec<Folder>, ErrorPayload> {
    state.db.list_folders(&workspace_id).map_err(map_err)
}

#[tauri::command]
pub fn create_folder(
    state: State<'_, AppState>,
    id: String,
    workspace_id: String,
    parent_id: Option<String>,
    name: String,
) -> Result<Folder, ErrorPayload> {
    let svc = WorkspaceService { db: &state.db };
    svc.create_folder(&id, &workspace_id, parent_id, &name)
        .map_err(map_err)
}

#[tauri::command]
pub fn list_projects(
    state: State<'_, AppState>,
    workspace_id: String,
) -> Result<Vec<Project>, ErrorPayload> {
    state.db.list_projects(&workspace_id).map_err(map_err)
}

#[tauri::command]
pub fn create_project(
    state: State<'_, AppState>,
    project: Project,
) -> Result<Project, ErrorPayload> {
    state.db.create_project(&project).map_err(map_err)?;
    Ok(project)
}

#[tauri::command]
pub fn list_documents(
    state: State<'_, AppState>,
    workspace_id: String,
) -> Result<Vec<DocumentMeta>, ErrorPayload> {
    state.db.list_documents(&workspace_id).map_err(map_err)
}

#[tauri::command]
pub fn import_markdown_folder(
    state: State<'_, AppState>,
    source_dir: String,
    workspace_id: String,
) -> Result<ImportReport, ErrorPayload> {
    let vault_root = resolve_workspace_root(&state.db, &workspace_id)?;
    fs_import_markdown_folder(Path::new(&source_dir), Path::new(&vault_root)).map_err(map_err)
}

/// Loopback-only HTTP proxy for local AI servers (Ollama / LM Studio) so WKWebView CORS
/// never blocks requests to http://127.0.0.1:1234 or http://127.0.0.1:11434.
#[tauri::command]
pub fn local_ai_request(
    method: String,
    url: String,
    body: Option<String>,
    timeout_secs: Option<u64>,
) -> Result<String, ErrorPayload> {
    let allowed = url.starts_with("http://127.0.0.1:1234/")
        || url.starts_with("http://127.0.0.1:11434/")
        || url.starts_with("http://localhost:1234/")
        || url.starts_with("http://localhost:11434/");
    if !allowed {
        return Err(ErrorPayload {
            code: "UNSAFE_ENDPOINT",
            message: format!("Blocked non-local AI endpoint: {url}"),
        });
    }
    let timeout = timeout_secs.unwrap_or(30).min(120).to_string();
    let mut cmd = std::process::Command::new("curl");
    cmd.args(["-sS", "--max-time", &timeout, "-X", &method, &url]);
    if let Some(payload) = body {
        cmd.args(["-H", "Content-Type: application/json", "-d", &payload]);
    }
    let output = cmd.output().map_err(|e| ErrorPayload {
        code: "IO_ERROR",
        message: format!("failed to run local AI request: {e}"),
    })?;
    if !output.status.success() {
        return Err(ErrorPayload {
            code: "AI_UNREACHABLE",
            message: String::from_utf8_lossy(&output.stderr).trim().to_string(),
        });
    }
    Ok(String::from_utf8_lossy(&output.stdout).to_string())
}
