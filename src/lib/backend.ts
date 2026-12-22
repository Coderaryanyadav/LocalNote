// Typed bridge between the React frontend and the Rust/Tauri v2 WorkspaceService.
// Never simulates successful database or filesystem operations.
import { invoke } from "@tauri-apps/api/core";

export interface BackendWorkspace {
  id: string;
  name: string;
  root_path: string;
}

export interface BackendDocumentMeta {
  id: string;
  workspace_id: string;
  folder_id: string | null;
  project_id: string | null;
  title: string;
  kind: "document" | "note";
  content_path: string;
  is_private: boolean;
  starred: boolean;
}

export interface HealthResponse {
  status: string;
  runtime: string;
  version: string;
}

export interface DbInfoResponse {
  schema_version: number;
  workspace_count: number;
}

export type BackendSyncStatus = "InSync" | "ExternallyModified" | "MissingOnDisk";

export class BackendUnavailableError extends Error {
  readonly code = "BACKEND_UNAVAILABLE";
  constructor(command: string) {
    super(
      `Desktop backend is not attached for "${command}". Run inside the Tauri desktop shell (npm run tauri dev) to execute SQLite and filesystem writes.`,
    );
    this.name = "BackendUnavailableError";
  }
}

export function isDesktopRuntime(): boolean {
  const w = window as unknown as { __TAURI_INTERNALS__?: unknown };
  return Boolean(w.__TAURI_INTERNALS__);
}

async function invokeReal<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isDesktopRuntime()) {
    throw new BackendUnavailableError(cmd);
  }
  return invoke<T>(cmd, args);
}

export interface BackendTaskRecord {
  id: string;
  workspace_id: string;
  project_id: string | null;
  doc_id: string | null;
  title: string;
  priority: "high" | "medium" | "low";
  due_date: string | null;
  done: boolean;
}

export interface BackendCalendarEventRecord {
  id: string;
  workspace_id: string;
  title: string;
  start_iso: string;
  kind: "meeting" | "focus" | "deadline";
}

export interface BackendFolder {
  id: string;
  workspace_id: string;
  parent_id: string | null;
  name: string;
}

export interface BackendProject {
  id: string;
  workspace_id: string;
  name: string;
  description: string;
  status: "active" | "paused" | "archived";
  progress: number;
}

export const backend = {
  healthCheck: () => invokeReal<HealthResponse>("health_check"),
  dbInfo: () => invokeReal<DbInfoResponse>("db_info"),
  dbIntegrityCheck: () => invokeReal<string>("db_integrity_check"),
  listWorkspaces: () => invokeReal<BackendWorkspace[]>("list_workspaces"),
  createWorkspace: (id: string, name: string, rootPath: string) =>
    invokeReal<BackendWorkspace>("create_workspace", { id, name, rootPath }),
  listFolders: (workspaceId: string) =>
    invokeReal<BackendFolder[]>("list_folders", { workspaceId }),
  createFolder: (id: string, workspaceId: string, parentId: string | null, name: string) =>
    invokeReal<BackendFolder>("create_folder", { id, workspaceId, parentId, name }),
  listProjects: (workspaceId: string) =>
    invokeReal<BackendProject[]>("list_projects", { workspaceId }),
  createProject: (project: BackendProject) =>
    invokeReal<BackendProject>("create_project", { project }),
  listDocuments: (workspaceId: string) =>
    invokeReal<BackendDocumentMeta[]>("list_documents", { workspaceId }),
  createDocument: (meta: BackendDocumentMeta, markdown: string) =>
    invokeReal<BackendDocumentMeta>("create_document", { meta, markdown }),
  readDocument: (id: string) =>
    invokeReal<[BackendDocumentMeta, string]>("read_document", { id }),
  updateDocument: (id: string, markdown: string) =>
    invokeReal<BackendDocumentMeta>("update_document", { id, markdown }),
  deleteDocument: (id: string) =>
    invokeReal<void>("delete_document", { id }),
  checkSyncStatus: (id: string, expectedContent: string) =>
    invokeReal<BackendSyncStatus>("check_sync_status", { id, expectedContent }),
  listTasks: (workspaceId: string) =>
    invokeReal<BackendTaskRecord[]>("list_tasks", { workspaceId }),
  createTask: (task: BackendTaskRecord) =>
    invokeReal<void>("create_task", { task }),
  toggleTask: (id: string) =>
    invokeReal<boolean>("toggle_task", { id }),
  listEvents: (workspaceId: string) =>
    invokeReal<BackendCalendarEventRecord[]>("list_events", { workspaceId }),
  createEvent: (event: BackendCalendarEventRecord) =>
    invokeReal<void>("create_event", { event }),
  listRevisions: (docId: string) =>
    invokeReal<{ id: string; doc_id: string; rev_number: number; checksum: string; content: string; reason: string }[]>("list_revisions", { docId }),
  restoreRevision: (docId: string, targetRev: number, currentContent: string) =>
    invokeReal<string>("restore_revision", { docId, targetRev, currentContent }),
  backupDatabase: (destPath: string) =>
    invokeReal<void>("backup_database", { destPath }),
  importMarkdownFolder: (sourceDir: string, workspaceId: string) =>
    invokeReal<{ imported: string[]; skipped_duplicates: string[]; unsupported: string[] }>(
      "import_markdown_folder",
      { sourceDir, workspaceId },
    ),
};
