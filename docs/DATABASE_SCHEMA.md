# LocalNote — Database Schema (`DATABASE_SCHEMA.md`)

Engine: **SQLite 3** (WAL journal mode, `foreign_keys = ON`).
Migrations: Non-destructive, sequential, tracked in `schema_migrations`.

## Tables & Relationships

### `schema_migrations`
| Column | Type | Constraints | Notes |
| --- | --- | --- | --- |
| `version` | `INTEGER` | `PRIMARY KEY` | Sequential migration number |
| `name` | `TEXT` | `NOT NULL` | Human-readable migration label |
| `applied_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` | UTC ISO timestamp |

### `workspaces`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` |
| `name` | `TEXT` | `NOT NULL` |
| `root_path` | `TEXT` | `NOT NULL UNIQUE` |
| `created_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` |
| `updated_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` |

### `folders`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` |
| `workspace_id` | `TEXT` | `NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE` |
| `parent_id` | `TEXT` | `REFERENCES folders(id) ON DELETE CASCADE` |
| `name` | `TEXT` | `NOT NULL` |
| `created_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` |

### `projects`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` |
| `workspace_id` | `TEXT` | `NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE` |
| `name` | `TEXT` | `NOT NULL` |
| `description` | `TEXT` | `NOT NULL DEFAULT ''` |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','archived'))` |
| `progress` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100)` |
| `updated_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` |

### `documents`
| Column | Type | Constraints |
| --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` |
| `workspace_id` | `TEXT` | `NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE` |
| `folder_id` | `TEXT` | `REFERENCES folders(id) ON DELETE SET NULL` |
| `project_id` | `TEXT` | `REFERENCES projects(id) ON DELETE SET NULL` |
| `title` | `TEXT` | `NOT NULL` |
| `kind` | `TEXT` | `NOT NULL DEFAULT 'document' CHECK (kind IN ('document','note'))` |
| `content_path` | `TEXT` | `NOT NULL DEFAULT ''` |
| `is_private` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (is_private IN (0,1))` |
| `starred` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (starred IN (0,1))` |
| `updated_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` |

### `settings`
| Column | Type | Constraints |
| --- | --- | --- |
| `key` | `TEXT` | `PRIMARY KEY` |
| `value` | `TEXT` | `NOT NULL` |
| `updated_at` | `TEXT` | `NOT NULL DEFAULT (datetime('now'))` |

## Indexes
- `idx_folders_workspace` on `folders(workspace_id)`
- `idx_projects_workspace` on `projects(workspace_id)`
- `idx_documents_workspace` on `documents(workspace_id)`
- `idx_documents_folder` on `documents(folder_id)`
- `idx_documents_project` on `documents(project_id)`

## Migrations
- **v1 (`001_initial_schema`)**: Creates `schema_migrations`, `workspaces`, `folders`, `projects`, `documents`, `settings`, and all indexes above inside a single transaction.
