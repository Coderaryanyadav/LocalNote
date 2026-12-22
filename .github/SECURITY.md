# Security Policy

## Local-First Security Architecture

LocalNote is designed around strict local-only data handling:
- **Authoritative Markdown files** live in your chosen local vault folder.
- **SQLite database** (`localnote.sqlite`, WAL mode, `foreign_keys = ON`) stores metadata, tasks, flashcards, settings, and recoverable revisions locally.
- **Loopback-only AI:** `local_ai_request` and `validateLocalEndpoint` restrict AI HTTP traffic strictly to `127.0.0.1` / `localhost` (LM Studio on port `1234`, Ollama on port `11434`).
- **Private note exclusion:** Notes marked `Private` are excluded from AI context retrieval and locked in the Context Inspector.
- **Filesystem safety:** `resolve_safe_path` blocks path traversal and symlink escapes; `atomic_write` prevents partial-write corruption.

See [docs/THREAT_MODEL.md](../docs/THREAT_MODEL.md) for known boundaries and threat analysis.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, use GitHub's **Private Vulnerability Reporting** feature on this repository:
`https://github.com/Coderaryanyadav/LocalNote/security/advisories/new`

Please include:
1. Steps to reproduce the issue.
2. Affected version and operating system.
3. Expected vs. actual behavior and potential impact.

Maintainers will acknowledge reports as soon as possible and coordinate a fix before public disclosure.
