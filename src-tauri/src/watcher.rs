use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

use notify::{Event, RecommendedWatcher, RecursiveMode, Watcher};

use crate::error::{AppError, AppResult};

fn should_ignore_path(vault_root: &Path, path: &Path) -> bool {
    let rel = path.strip_prefix(vault_root).unwrap_or(path);
    rel.components().any(|comp| {
        let s = comp.as_os_str().to_string_lossy();
        s.starts_with('.') || s.ends_with(".tmp")
    })
}

/// Holds the active filesystem watcher alive. Dropping it cleanly stops watching.
pub struct VaultWatcher {
    _watcher: RecommendedWatcher,
    pub root: PathBuf,
}

impl VaultWatcher {
    /// Starts watching `vault_root` recursively with a 300ms debounce window.
    /// Hidden files/folders (`.obsidian`, `.git`, `.tmp`) are ignored to avoid
    /// infinite loops from atomic writes.
    pub fn start<F>(vault_root: PathBuf, on_change: F) -> AppResult<Self>
    where
        F: Fn() + Send + 'static,
    {
        let (tx, rx) = mpsc::channel::<notify::Result<Event>>();
        let mut watcher = RecommendedWatcher::new(
            move |res| {
                let _ = tx.send(res);
            },
            notify::Config::default(),
        )
        .map_err(|e| AppError::Validation(format!("failed to create vault watcher: {e}")))?;

        watcher
            .watch(&vault_root, RecursiveMode::Recursive)
            .map_err(|e| AppError::Validation(format!("failed to watch vault root: {e}")))?;

        let watch_root_check = vault_root.clone();
        thread::spawn(move || {
            let debounce = Duration::from_millis(300);
            let mut pending_since: Option<Instant> = None;

            loop {
                let wait = if let Some(since) = pending_since {
                    let elapsed = since.elapsed();
                    if elapsed >= debounce {
                        pending_since = None;
                        on_change();
                        continue;
                    }
                    debounce - elapsed
                } else {
                    Duration::from_secs(60)
                };

                match rx.recv_timeout(wait) {
                    Ok(Ok(event)) => {
                        let relevant = event
                            .paths
                            .iter()
                            .any(|p| !should_ignore_path(&watch_root_check, p));
                        if relevant && pending_since.is_none() {
                            pending_since = Some(Instant::now());
                        }
                    }
                    Ok(Err(_)) => continue,
                    Err(mpsc::RecvTimeoutError::Timeout) => {
                        if pending_since.is_some() {
                            pending_since = None;
                            on_change();
                        }
                    }
                    Err(mpsc::RecvTimeoutError::Disconnected) => break,
                }
            }
        });

        Ok(Self {
            _watcher: watcher,
            root: vault_root,
        })
    }
}
