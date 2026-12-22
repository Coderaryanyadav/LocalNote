# Contributing to LocalNote

Thank you for helping improve LocalNote! We welcome bug reports, documentation updates, and focused pull requests.

## Getting Started

### Prerequisites
- **Node.js** 22+
- **pnpm** 10+
- **Rust** stable toolchain (`rustup`)
- **macOS** Xcode Command Line Tools (for Tauri on macOS) or **Windows** WebView2 + Visual Studio C++ Build Tools

### Local Setup
```bash
git clone https://github.com/Coderaryanyadav/LocalNote.git
cd LocalNote
pnpm install
npm run tauri dev
```

## Making Changes

1. Create a feature branch from `main`:
   ```bash
   git checkout -b feat/short-description
   ```
2. Keep changes focused and minimal. Preserve local-first storage principles:
   - Ordinary Markdown files on disk are the source of truth.
   - Never send user notes to non-loopback endpoints (`127.0.0.1` / `localhost` only).
   - Never leak private notes (`isPrivate = true`) into AI prompts.
   - Never introduce fake/sample data into production code paths.
3. Run all verification checks before opening a PR:
   ```bash
   npm run typecheck
   npm run build
   cd src-tauri && cargo test
   ```

## Commit Style
Use concise [Conventional Commits](https://www.conventionalcommits.org/):
- `feat:` new user-facing capability
- `fix:` bug fix
- `docs:` documentation only
- `refactor:` code cleanup without behavior change
- `chore:` tooling, CI, or dependency updates

## Pull Requests
Fill out the PR template, explain what changed and why, and note what was actually verified vs. what still needs manual runtime testing.
