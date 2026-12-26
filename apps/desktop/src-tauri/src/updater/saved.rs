//! Keeps a downloaded launcher update on disk (#2477). A launcher that is
//! closed, or a PC that is shut down, before the restart used to download the
//! same 13 MB again at every start until the player pressed "Restart".
//!
//! The file counts only when its signature still fits the update that titan.tf
//! offers, so a changed or damaged one is never installed.

use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_updater::Update;

/// The file of `version`; `None` when it can't be a file name.
fn file_name(version: &str) -> Option<String> {
    let plain = |c: char| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '+');
    (!version.is_empty() && version.chars().all(plain)).then(|| format!("{version}.update"))
}

fn folder<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    Some(app.path().app_cache_dir().ok()?.join("updates"))
}

fn write(dir: &Path, name: &str, bytes: &[u8]) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    keep_only(dir, None);
    let temp = dir.join("download.tmp");
    std::fs::write(&temp, bytes)?;
    std::fs::rename(temp, dir.join(name))
}

/// Deletes what is in `dir`, except the file `name`.
fn keep_only(dir: &Path, name: Option<&str>) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        if name.is_none_or(|name| entry.file_name() != name) {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

/// The bytes of `name` when `is_intact`; whatever else is in `dir` goes.
fn read(dir: &Path, name: &str, is_intact: impl Fn(&[u8]) -> bool) -> Option<Vec<u8>> {
    let bytes = std::fs::read(dir.join(name)).ok().filter(|bytes| is_intact(bytes));
    keep_only(dir, bytes.is_some().then_some(name));
    bytes
}

/// Saves a verified download; a failure costs only the next download.
pub async fn save<R: Runtime>(app: &AppHandle<R>, version: &str, bytes: &[u8]) {
    let (Some(dir), Some(name)) = (folder(app), file_name(version)) else { return };
    let bytes = bytes.to_vec();
    match tokio::task::spawn_blocking(move || write(&dir, &name, &bytes)).await {
        Ok(Ok(())) => {}
        Ok(Err(e)) => log::info!("update {version} is only kept until the launcher closes: {e}"),
        Err(e) => log::warn!("update {version} was not saved: {e}"),
    }
}

/// The saved download of `update`, checked again.
pub async fn load<R: Runtime>(app: &AppHandle<R>, update: &Update) -> Option<Vec<u8>> {
    let (dir, name, update) = (folder(app)?, file_name(&update.version)?, update.clone());
    let read = move || read(&dir, &name, |bytes| update.verify(bytes).is_ok());
    tokio::task::spawn_blocking(read).await.ok().flatten()
}

/// Deletes the saved download once this version is the newest.
pub async fn clear<R: Runtime>(app: &AppHandle<R>) {
    if let Some(dir) = folder(app) {
        let _ = tokio::task::spawn_blocking(move || keep_only(&dir, None)).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_update_is_kept_until_another_one_comes() {
        let root = tempfile::tempdir().expect("tempdir");
        let dir = root.path().join("updates");
        assert_eq!(read(&dir, "0.2.46.update", |_| true), None);
        write(&dir, "0.2.46.update", b"setup").expect("save");
        assert_eq!(read(&dir, "0.2.46.update", |bytes| bytes == b"setup").as_deref(), Some(&b"setup"[..]));

        write(&dir, "0.2.47.update", b"newer").expect("save");
        assert_eq!(std::fs::read_dir(&dir).expect("dir").count(), 1, "only the newest is kept");
        keep_only(&dir, None);
        assert_eq!(std::fs::read_dir(&dir).expect("dir").count(), 0);
    }

    #[test]
    fn a_changed_file_is_deleted() {
        let dir = tempfile::tempdir().expect("tempdir");
        write(dir.path(), "0.2.46.update", b"changed").expect("save");
        assert_eq!(read(dir.path(), "0.2.46.update", |bytes| bytes == b"setup"), None);
        assert!(!dir.path().join("0.2.46.update").exists());
    }

    #[test]
    fn a_version_is_never_a_path() {
        assert_eq!(file_name("0.2.46-beta.1+7").as_deref(), Some("0.2.46-beta.1+7.update"));
        for odd in ["", "../1", "a/b", "a\\b", "c:x"] {
            assert_eq!(file_name(odd), None, "{odd}");
        }
    }
}
