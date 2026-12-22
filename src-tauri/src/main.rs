#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod commands;

use std::fs;

use commands::AppState;
use localnote_backend::Database;
use tauri::Manager;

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
            if db.list_workspaces().unwrap_or_default().is_empty() {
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
            app.manage(AppState { db });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::health_check,
            commands::db_info,
            commands::db_integrity_check,
            commands::list_workspaces,
            commands::create_workspace,
            commands::list_folders,
            commands::create_folder,
            commands::list_projects,
            commands::create_project,
            commands::list_documents,
            commands::create_document,
            commands::read_document,
            commands::update_document,
            commands::delete_document,
            commands::check_sync_status,
            commands::list_tasks,
            commands::create_task,
            commands::toggle_task,
            commands::list_events,
            commands::create_event,
            commands::list_revisions,
            commands::restore_revision,
            commands::backup_database,
            commands::import_markdown_folder,
            commands::local_ai_request,
        ])
        .run(tauri::generate_context!())
        .expect("error while running LocalNote desktop application");
}
