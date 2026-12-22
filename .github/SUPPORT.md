# Support

Need help with LocalNote?

- **Bug reports & feature requests:** Open an issue on [GitHub Issues](https://github.com/Coderaryanyadav/LocalNote/issues) using the matching template.
- **Security issues:** See [SECURITY.md](SECURITY.md) — please use private vulnerability reporting.
- **Troubleshooting:** Check [docs/VERIFICATION_REPORT.md](../docs/VERIFICATION_REPORT.md) and [docs/THREAT_MODEL.md](../docs/THREAT_MODEL.md).

## Common Questions

### Why does AI Assistant say "Offline"?
LocalNote never calls cloud APIs. Start **LM Studio** (default `http://127.0.0.1:1234`) or **Ollama** (default `http://127.0.0.1:11434`), make sure a chat model is loaded, and click **Load model** in the AI panel.

### Where are my notes stored?
Your Markdown notes and attachments live directly in the local vault folder you opened. App metadata (tasks, flashcards, revisions, settings) is stored locally in SQLite inside your OS application data directory (`app.localnote.desktop/localnote.sqlite`).

### macOS says the app cannot be opened (unsigned build)
Unsigned builds downloaded outside the Mac App Store can be opened by right-clicking `LocalNote.app` → **Open** (or removing quarantine via `xattr -d com.apple.quarantine /Applications/LocalNote.app`).
