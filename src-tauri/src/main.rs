#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;

use std::fs;
use std::path::PathBuf;

use commands::AppState;
use localnote_backend::{rebuild_vault_index, Database, VaultWatcher};
use tauri::{Emitter, Manager};

fn ws_root_for_watch_log(path: &str) -> &str {
    path
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|err| format!("failed to resolve app data dir: {err}"))?;
            fs::create_dir_all(&data_dir)
                .map_err(|err| format!("failed to create app data dir: {err}"))?;
            let db_path = data_dir.join("localnote.sqlite");
            let db = Database::open_file(&db_path)
                .map_err(|err| format!("failed to initialize SQLite at {}: {err}", db_path.display()))?;
            let existing_workspaces = db
                .list_workspaces()
                .map_err(|err| format!("failed to query workspaces at startup: {err}"))?;
            if existing_workspaces.is_empty() {
                let default_root = data_dir.join("workspaces").join("studio");
                fs::create_dir_all(default_root.join("inbox"))
                    .map_err(|err| format!("failed to create default workspace dir: {err}"))?;
                let svc = localnote_backend::WorkspaceService { db: &db };
                svc.create("studio", "LocalNote Studio", &default_root)
                    .map_err(|err| format!("failed to create default workspace: {err}"))?;
                svc.create_folder("inbox", "studio", None, "Inbox")
                    .map_err(|err| format!("failed to create default inbox folder: {err}"))?;
            }
            let version = db.schema_version().unwrap_or(0);
            println!(
                "[localnote] SQLite initialized at {} (schema v{version})",
                db_path.display()
            );

            // Reconcile vault on startup & watch for real-time two-way changes from Finder / VS Code / Obsidian.
            if let Some(active_ws) = db.list_workspaces().ok().and_then(|mut list| list.pop()) {
                let ws_root = PathBuf::from(&active_ws.root_path);
                if ws_root.exists() {
                    let _ = rebuild_vault_index(&db, &active_ws.id, &ws_root);
                    let app_handle = app.handle().clone();
                    let db_for_watch = db.clone();
                    let ws_id = active_ws.id.clone();
                    let ws_root_for_watch = ws_root.clone();
                    if let Ok(watcher) = VaultWatcher::start(ws_root, move || {
                        let _ = rebuild_vault_index(&db_for_watch, &ws_id, &ws_root_for_watch);
                        let _ = app_handle.emit("vault-changed", &ws_id);
                    }) {
                        app.manage(watcher);
                        println!("[localnote] Watching vault for real-time changes: {}", ws_root_for_watch_log(&active_ws.root_path));
                    }
                }
            }

            app.manage(AppState { db });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::health_check,
            commands::db_info,
            commands::db_integrity_check,
            commands::get_hardware_info,
            commands::start_lm_studio_server,
            commands::get_setting,
            commands::set_setting,
            commands::list_workspaces,
            commands::create_workspace,
            commands::list_folders,
            commands::create_folder,
            commands::list_projects,
            commands::create_project,
            commands::update_project,
            commands::delete_project,
            commands::list_documents,
            commands::create_document,
            commands::read_document,
            commands::read_vault_file_bytes,
            commands::update_document,
            commands::update_document_meta,
            commands::delete_document,
            commands::check_sync_status,
            commands::list_tasks,
            commands::create_task,
            commands::update_task,
            commands::delete_task,
            commands::toggle_task,
            commands::list_events,
            commands::create_event,
            commands::list_revisions,
            commands::restore_revision,
            commands::backup_database,
            commands::rebuild_vault_index,
            commands::pick_folder,
            commands::open_vault_folder,
            commands::import_markdown_folder,
            commands::local_ai_request,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LocalNote desktop application");
}
