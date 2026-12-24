use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};

use localnote_backend::{
    backup_sqlite, create_event as db_create_event, create_task as db_create_task,
    delete_task as db_delete_task, import_markdown_folder as fs_import_markdown_folder,
    list_events as db_list_events, list_revisions as db_list_revisions,
    list_tasks as db_list_tasks, restore_revision as db_restore_revision,
    toggle_task as db_toggle_task, update_task as db_update_task, CalendarEventRecord, Database,
    DocumentMeta, DocumentRevision, ErrorPayload, Folder, ImportReport, Project, SyncStatus,
    TaskRecord, VaultScanReport, VaultWatcher, Workspace, WorkspaceService,
};

pub struct AppState {
    pub db: Database,
    pub watcher: Mutex<Option<VaultWatcher>>,
}

pub fn replace_vault_watcher(
    app_handle: &AppHandle,
    state: &AppState,
    workspace_id: &str,
    vault_root: PathBuf,
) -> Result<(), ErrorPayload> {
    if !vault_root.exists() {
        return Ok(());
    }
    let handle = app_handle.clone();
    let db_for_watch = state.db.clone();
    let ws_id = workspace_id.to_string();
    let root_for_watch = vault_root.clone();
    let watcher = VaultWatcher::start(vault_root, move || {
        let _ = localnote_backend::rebuild_vault_index(&db_for_watch, &ws_id, &root_for_watch);
        let _ = handle.emit("vault-changed", &ws_id);
    })
    .map_err(map_err)?;
    let mut slot = state.watcher.lock().map_err(|_| ErrorPayload {
        code: "INTERNAL_ERROR",
        message: "watcher lock poisoned".into(),
    })?;
    *slot = Some(watcher);
    Ok(())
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
pub fn read_vault_file_bytes(
    state: State<'_, AppState>,
    id: String,
) -> Result<(DocumentMeta, Vec<u8>), ErrorPayload> {
    let meta = state.db.get_document(&id).map_err(map_err)?;
    let root = resolve_workspace_root(&state.db, &meta.workspace_id)?;
    let target = localnote_backend::fs_ops::resolve_safe_path(
        Path::new(&root),
        Path::new(&meta.content_path),
    )
    .map_err(map_err)?;
    let bytes = std::fs::read(&target).map_err(|e| ErrorPayload {
        code: "IO_ERROR",
        message: format!("Failed to read file bytes: {e}"),
    })?;
    Ok((meta, bytes))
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
pub fn update_document_meta(
    state: State<'_, AppState>,
    id: String,
    title: Option<String>,
    is_private: Option<bool>,
    starred: Option<bool>,
    folder_id: Option<String>,
    project_id: Option<String>,
    clear_project: Option<bool>,
) -> Result<DocumentMeta, ErrorPayload> {
    let mut meta = state.db.get_document(&id).map_err(map_err)?;
    if let Some(t) = title {
        meta.title = t;
    }
    if let Some(p) = is_private {
        meta.is_private = p;
    }
    if let Some(s) = starred {
        meta.starred = s;
    }
    if folder_id.is_some() {
        meta.folder_id = folder_id;
    }
    if clear_project.unwrap_or(false) {
        meta.project_id = None;
    } else if project_id.is_some() {
        meta.project_id = project_id;
    }
    state.db.upsert_document(&meta).map_err(map_err)?;
    Ok(meta)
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

#[derive(Debug, Serialize)]
pub struct HardwareInfo {
    pub ram_gb: u64,
    pub cpu_cores: usize,
    pub arch: String,
    pub tier: String,
    pub recommended_context: usize,
    pub recommended_models: Vec<String>,
}

#[tauri::command]
pub fn get_hardware_info() -> HardwareInfo {
    let cpu_cores = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(4);
    let arch = std::env::consts::ARCH.to_string();

    #[cfg(target_os = "macos")]
    let ram_bytes: u64 = std::process::Command::new("sysctl")
        .args(["-n", "hw.memsize"])
        .output()
        .ok()
        .and_then(|o| String::from_utf8_lossy(&o.stdout).trim().parse::<u64>().ok())
        .unwrap_or(8 * 1024 * 1024 * 1024);

    #[cfg(not(target_os = "macos"))]
    let ram_bytes: u64 = 16 * 1024 * 1024 * 1024;

    let ram_gb = (ram_bytes / (1024 * 1024 * 1024)).max(1);
    let (tier, recommended_context, recommended_models) = if ram_gb <= 8 {
        (
            "low".to_string(),
            4096,
            vec!["qwen2.5:1.5b".into(), "llama3.2:1b".into(), "gemma3:1b".into()],
        )
    } else if ram_gb <= 24 {
        (
            "mid".to_string(),
            8192,
            vec!["qwen3.5:9b".into(), "llama3.2:3b".into(), "gemma3:4b".into()],
        )
    } else {
        (
            "high".to_string(),
            16384,
            vec!["gemma4:12b".into(), "qwen3:32b".into(), "mistral-nemo".into()],
        )
    };

    HardwareInfo {
        ram_gb,
        cpu_cores,
        arch,
        tier,
        recommended_context,
        recommended_models,
    }
}

#[tauri::command]
pub async fn start_lm_studio_server() -> Result<String, ErrorPayload> {
    tauri::async_runtime::spawn_blocking(|| {
        let mut candidates: Vec<std::path::PathBuf> = vec![std::path::PathBuf::from("lms")];
        if let Some(home) = std::env::var_os("HOME") {
            candidates.insert(0, std::path::PathBuf::from(home).join(".lmstudio/bin/lms"));
        }
        let bin = candidates
            .into_iter()
            .find(|p| p.as_os_str() == "lms" || p.exists())
            .ok_or_else(|| ErrorPayload {
                code: "NOT_FOUND",
                message: "LM Studio CLI (lms) not found. Open LM Studio and enable Local Server.".into(),
            })?;

        let output = std::process::Command::new(bin)
            .args(["server", "start"])
            .output()
            .map_err(|e| ErrorPayload {
                code: "IO_ERROR",
                message: format!("Failed to start LM Studio server: {e}"),
            })?;
        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            return Err(ErrorPayload {
                code: "START_FAILED",
                message: if stderr.is_empty() {
                    "LM Studio server failed to start.".into()
                } else {
                    stderr
                },
            });
        }
        Ok("LM Studio server started on http://127.0.0.1:1234".into())
    })
    .await
    .map_err(|e| ErrorPayload {
        code: "TASK_ERROR",
        message: format!("LM Studio start task failed: {e}"),
    })?
}

#[tauri::command]
pub fn db_integrity_check(state: State<'_, AppState>) -> Result<String, ErrorPayload> {
    state.db.integrity_check().map_err(map_err)
}

#[tauri::command]
pub fn get_setting(state: State<'_, AppState>, key: String) -> Result<Option<String>, ErrorPayload> {
    state.db.get_setting(&key).map_err(map_err)
}

#[tauri::command]
pub fn set_setting(
    state: State<'_, AppState>,
    key: String,
    value: String,
) -> Result<(), ErrorPayload> {
    state.db.set_setting(&key, &value).map_err(map_err)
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
pub fn update_task(state: State<'_, AppState>, task: TaskRecord) -> Result<(), ErrorPayload> {
    state
        .db
        .with_conn(|conn| db_update_task(conn, &task))
        .map_err(map_err)
}

#[tauri::command]
pub fn delete_task(state: State<'_, AppState>, id: String) -> Result<(), ErrorPayload> {
    state
        .db
        .with_conn(|conn| db_delete_task(conn, &id))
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
    let restored = state
        .db
        .with_conn(|conn| db_restore_revision(conn, &doc_id, target_rev, &current_content))
        .map_err(map_err)?;
    let meta = state.db.get_document(&doc_id).map_err(map_err)?;
    let root = resolve_workspace_root(&state.db, &meta.workspace_id)?;
    let target = localnote_backend::fs_ops::resolve_safe_path(
        Path::new(&root),
        Path::new(&meta.content_path),
    )
    .map_err(map_err)?;
    localnote_backend::fs_ops::atomic_write(&target, &restored).map_err(map_err)?;
    Ok(restored)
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
pub fn update_project(
    state: State<'_, AppState>,
    project: Project,
) -> Result<Project, ErrorPayload> {
    state.db.update_project(&project).map_err(map_err)?;
    Ok(project)
}

#[tauri::command]
pub fn delete_project(state: State<'_, AppState>, id: String) -> Result<(), ErrorPayload> {
    state.db.delete_project(&id).map_err(map_err)
}

#[tauri::command]
pub fn list_documents(
    state: State<'_, AppState>,
    workspace_id: String,
) -> Result<Vec<DocumentMeta>, ErrorPayload> {
    state.db.list_documents(&workspace_id).map_err(map_err)
}

#[tauri::command]
pub fn rebuild_vault_index(
    app: AppHandle,
    state: State<'_, AppState>,
    workspace_id: String,
) -> Result<VaultScanReport, ErrorPayload> {
    let vault_root = resolve_workspace_root(&state.db, &workspace_id)?;
    let root_path = Path::new(&vault_root);
    let report = localnote_backend::rebuild_vault_index(&state.db, &workspace_id, root_path)
        .map_err(map_err)?;
    if let Err(err) = replace_vault_watcher(&app, &state, &workspace_id, root_path.to_path_buf()) {
        eprintln!("[localnote] Vault watcher warning for {workspace_id}: {err:?}");
    }
    Ok(report)
}

#[tauri::command]
pub fn watch_vault(
    app: AppHandle,
    state: State<'_, AppState>,
    workspace_id: String,
) -> Result<VaultScanReport, ErrorPayload> {
    let vault_root = resolve_workspace_root(&state.db, &workspace_id)?;
    let root_path = Path::new(&vault_root);
    let report = localnote_backend::rebuild_vault_index(&state.db, &workspace_id, root_path)
        .map_err(map_err)?;
    replace_vault_watcher(&app, &state, &workspace_id, root_path.to_path_buf())?;
    Ok(report)
}

#[tauri::command]
pub fn sync_vault_from_disk(
    app: AppHandle,
    state: State<'_, AppState>,
    workspace_id: String,
) -> Result<VaultScanReport, ErrorPayload> {
    watch_vault(app, state, workspace_id)
}

#[tauri::command]
pub fn remove_vault(
    state: State<'_, AppState>,
    workspace_id: String,
) -> Result<(), ErrorPayload> {
    state.db.delete_workspace(&workspace_id).map_err(map_err)
}

#[tauri::command]
pub fn search_vault(
    state: State<'_, AppState>,
    workspace_id: String,
    query: String,
) -> Result<Vec<localnote_backend::SearchHit>, ErrorPayload> {
    let docs = state.db.list_documents(&workspace_id).map_err(map_err)?;
    let root = resolve_workspace_root(&state.db, &workspace_id)?;
    let mut engine = localnote_backend::SearchAndGraph::new();
    for d in docs {
        let full = localnote_backend::fs_ops::resolve_safe_path(Path::new(&root), Path::new(&d.content_path));
        let content = full
            .ok()
            .and_then(|p| std::fs::read_to_string(p).ok())
            .unwrap_or_default();
        engine.index_document(localnote_backend::SearchDoc {
            id: d.id,
            title: d.title,
            content,
        });
    }
    Ok(engine.search(&query))
}

#[tauri::command]
pub fn open_vault_file_native(
    state: State<'_, AppState>,
    id: String,
) -> Result<(), ErrorPayload> {
    let meta = state.db.get_document(&id).map_err(map_err)?;
    let vault_root = resolve_workspace_root(&state.db, &meta.workspace_id)?;
    let target = localnote_backend::fs_ops::resolve_safe_path(Path::new(&vault_root), Path::new(&meta.content_path))
        .map_err(map_err)?;
    if !target.exists() {
        return Err(ErrorPayload {
            code: "NOT_FOUND",
            message: format!("File not found on disk: {}", meta.content_path),
        });
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&target)
            .spawn()
            .map_err(|e| ErrorPayload {
                code: "IO_ERROR",
                message: format!("Failed to open file in native app: {e}"),
            })?;
        return Ok(());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer.exe")
            .arg(&target)
            .spawn()
            .map_err(|e| ErrorPayload {
                code: "IO_ERROR",
                message: format!("Failed to open file in native app: {e}"),
            })?;
        return Ok(());
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        std::process::Command::new("xdg-open")
            .arg(&target)
            .spawn()
            .map_err(|e| ErrorPayload {
                code: "IO_ERROR",
                message: format!("Failed to open file in native app: {e}"),
            })?;
        Ok(())
    }
}

/// Opens an existing directory (or creates a new one) as an Obsidian-style vault,
/// ensures `.obsidian/` and `Attachments/` exist, and indexes all Markdown files.
/// Opens a native OS folder picker dialog so the user can point to any folder
/// and open it as an Obsidian-style vault without typing a path manually.
#[tauri::command]
pub async fn pick_folder() -> Result<Option<String>, ErrorPayload> {
    tauri::async_runtime::spawn_blocking(|| {
        #[cfg(target_os = "macos")]
        {
            let output = std::process::Command::new("osascript")
                .args([
                    "-e",
                    r#"POSIX path of (choose folder with prompt "Select a folder to open as a LocalNote vault")"#,
                ])
                .output()
                .map_err(|e| ErrorPayload {
                    code: "IO_ERROR",
                    message: format!("failed to open folder picker: {e}"),
                })?;
            if !output.status.success() {
                // User cancelled dialog
                return Ok(None);
            }
            let path = String::from_utf8_lossy(&output.stdout)
                .trim()
                .trim_end_matches('/')
                .to_string();
            return Ok(if path.is_empty() { None } else { Some(path) });
        }
        #[cfg(target_os = "windows")]
        {
            let output = std::process::Command::new("powershell")
                .args([
                    "-NoProfile",
                    "-Command",
                    "Add-Type -AssemblyName System.Windows.Forms; $f = New-Object System.Windows.Forms.FolderBrowserDialog; if ($f.ShowDialog() -eq 'OK') { $f.SelectedPath }",
                ])
                .output()
                .map_err(|e| ErrorPayload {
                    code: "IO_ERROR",
                    message: format!("failed to open folder picker: {e}"),
                })?;
            if !output.status.success() {
                return Ok(None);
            }
            let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
            return Ok(if path.is_empty() { None } else { Some(path) });
        }
        #[cfg(target_os = "linux")]
        {
            let output = std::process::Command::new("zenity")
                .args(["--file-selection", "--directory", "--title=Select a folder to open as a LocalNote vault"])
                .output()
                .map_err(|e| ErrorPayload {
                    code: "IO_ERROR",
                    message: format!("failed to open folder picker (install zenity): {e}"),
                })?;
            if !output.status.success() {
                return Ok(None);
            }
            let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
            return Ok(if path.is_empty() { None } else { Some(path) });
        }
        #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
        {
            Err(ErrorPayload {
                code: "UNSUPPORTED",
                message: "Native folder picker is not supported on this OS.".into(),
            })
        }
    })
    .await
    .map_err(|e| ErrorPayload {
        code: "TASK_ERROR",
        message: format!("folder picker task error: {e}"),
    })?
}

#[tauri::command]
pub fn open_vault_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
    name: String,
) -> Result<(Workspace, VaultScanReport), ErrorPayload> {
    let root = Path::new(path.trim());
    if !root.is_absolute() {
        return Err(ErrorPayload {
            code: "UNSAFE_PATH",
            message: "Vault folder path must be an absolute path.".into(),
        });
    }
    let trimmed_name = name.trim();
    if trimmed_name.is_empty() {
        return Err(ErrorPayload {
            code: "VALIDATION_ERROR",
            message: "Vault name is required.".into(),
        });
    }
    localnote_backend::ensure_obsidian_layout(root).map_err(map_err)?;
    let _ = localnote_backend::set_attachment_folder(root, "Attachments");
    let root_str = root.to_string_lossy().to_string();
    let existing = state.db.list_workspaces().map_err(map_err)?;
    let ws = if let Some(found) = existing.into_iter().find(|w| w.root_path == root_str) {
        found
    } else {
        let id = format!("ws-{}", localnote_backend::content_checksum(&root_str));
        let svc = WorkspaceService { db: &state.db };
        svc.create(&id, trimmed_name, root).map_err(map_err)?
    };
    let report = localnote_backend::rebuild_vault_index(&state.db, &ws.id, root).map_err(map_err)?;
    if let Err(err) = replace_vault_watcher(&app, &state, &ws.id, root.to_path_buf()) {
        eprintln!("[localnote] Vault watcher warning for {}: {err:?}", ws.id);
    }
    Ok((ws, report))
}

#[tauri::command]
pub fn import_markdown_folder(
    state: State<'_, AppState>,
    source_dir: String,
    workspace_id: String,
) -> Result<ImportReport, ErrorPayload> {
    let vault_root = resolve_workspace_root(&state.db, &workspace_id)?;
    let report = fs_import_markdown_folder(Path::new(&source_dir), Path::new(&vault_root))
        .map_err(map_err)?;
    localnote_backend::rebuild_vault_index(&state.db, &workspace_id, Path::new(&vault_root))
        .map_err(map_err)?;
    Ok(report)
}

/// Loopback-only async HTTP proxy for local AI servers (Ollama / LM Studio).
/// Pipes request bodies via stdin (`-d @-`) so private notes never appear in OS process args,
/// restricts methods to GET/POST, uses `--fail-with-body`, and never blocks the IPC thread.
#[tauri::command]
pub async fn local_ai_request(
    method: String,
    url: String,
    body: Option<String>,
    timeout_secs: Option<u64>,
) -> Result<String, ErrorPayload> {
    let method_upper = method.to_uppercase();
    if method_upper != "GET" && method_upper != "POST" {
        return Err(ErrorPayload {
            code: "INVALID_METHOD",
            message: format!("Unsupported HTTP method: {method}. Only GET and POST are allowed."),
        });
    }
    let allowed = url.starts_with("http://127.0.0.1:1234/")
        || url.starts_with("http://127.0.0.1:11434/")
        || url.starts_with("http://localhost:1234/")
        || url.starts_with("http://localhost:11434/")
        || url.starts_with("http://[::1]:1234/")
        || url.starts_with("http://[::1]:11434/");
    if !allowed {
        return Err(ErrorPayload {
            code: "UNSAFE_ENDPOINT",
            message: format!("Blocked non-local AI endpoint: {url}"),
        });
    }
    let timeout = timeout_secs.unwrap_or(30).clamp(1, 120).to_string();

    tauri::async_runtime::spawn_blocking(move || {
        use std::io::Write;
        use std::process::{Command, Stdio};

        let mut cmd = Command::new("curl");
        cmd.args(["-sS", "--fail-with-body", "--max-time", &timeout, "-X", &method_upper, &url])
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        if body.is_some() {
            cmd.args(["-H", "Content-Type: application/json", "-d", "@-"])
                .stdin(Stdio::piped());
        } else {
            cmd.stdin(Stdio::null());
        }

        let mut child = cmd.spawn().map_err(|e| ErrorPayload {
            code: "IO_ERROR",
            message: format!("failed to spawn curl for local AI request: {e}"),
        })?;

        if let Some(payload) = body {
            if let Some(mut stdin) = child.stdin.take() {
                stdin.write_all(payload.as_bytes()).map_err(|e| ErrorPayload {
                    code: "IO_ERROR",
                    message: format!("failed to write AI request body to stdin: {e}"),
                })?;
            }
        }

        let output = child.wait_with_output().map_err(|e| ErrorPayload {
            code: "IO_ERROR",
            message: format!("failed to wait for local AI request: {e}"),
        })?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
            let detail = if !stderr.is_empty() { stderr } else { stdout };
            return Err(ErrorPayload {
                code: "AI_REQUEST_FAILED",
                message: detail,
            });
        }
        Ok(String::from_utf8_lossy(&output.stdout).to_string())
    })
    .await
    .map_err(|e| ErrorPayload {
        code: "TASK_ERROR",
        message: format!("local AI task join error: {e}"),
    })?
}
