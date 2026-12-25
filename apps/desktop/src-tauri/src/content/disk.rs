//! A pack's folders on disk: where they are, what is in them, and the swap that
//! puts a new version in place.

use std::collections::HashSet;
use std::path::{Path, PathBuf};

use tokio_util::sync::CancellationToken;

use super::download;
use super::manifest::{pack_dir_name, LocalFile, LocalPack, STATE_FILE};
use crate::error::{AppError, AppResult};
use crate::fsutil;
use crate::steam::running::{check_closed, Running};
use crate::tf2::Tf2Install;

pub(super) struct PackPaths {
    pub(super) enabled: PathBuf,
    pub(super) disabled: PathBuf,
    pub(super) staging: PathBuf,
    pub(super) old: PathBuf,
}

impl PackPaths {
    pub(super) fn new(tf2: &Tf2Install, key: &str) -> Self {
        let dir = pack_dir_name(key);
        let staging_root = tf2.packs_staging_dir();
        Self {
            enabled: tf2.custom_dir.join(&dir),
            disabled: tf2.disabled_dir().join(&dir),
            staging: staging_root.join(key),
            old: staging_root.join(format!("{key}.old")),
        }
    }

    /// Where the pack currently lives (disabled packs are updated in place).
    pub(super) fn current(&self) -> (&Path, bool) {
        if !self.enabled.exists() && self.disabled.exists() {
            (&self.disabled, true)
        } else {
            (&self.enabled, false)
        }
    }

    /// Undoes a swap interrupted between its two renames (crash / power
    /// loss): the pack folder is gone but `<key>.old` still holds it.
    pub(super) async fn recover(&self) -> AppResult<()> {
        let exists = |p: &Path| p.try_exists().unwrap_or(true);
        if !exists(&self.enabled) && !exists(&self.disabled) && self.old.is_dir() {
            log::warn!("recovering {} from an interrupted update", self.enabled.display());
            if let Some(parent) = self.enabled.parent() {
                tokio::fs::create_dir_all(parent).await?;
            }
            fsutil::rename_retry_async(&self.old, &self.enabled).await?;
        }
        Ok(())
    }
}

pub(super) async fn read_local(dir: &Path) -> Option<LocalPack> {
    let bytes = tokio::fs::read(dir.join(STATE_FILE)).await.ok()?;
    serde_json::from_slice(&bytes).ok()
}

/// Hashes every file actually on disk (repair / unknown state). Checks
/// `cancel` between files and between chunks of each file, and reports
/// `(files_done, files_total)`.
pub(super) async fn scan_disk(
    dir: PathBuf,
    cancel: CancellationToken,
    progress: impl Fn(u64, u64) + Send + 'static,
) -> AppResult<Vec<LocalFile>> {
    crate::low_priority::spawn(move || -> AppResult<Vec<LocalFile>> {
        let mut out = Vec::new();
        if !dir.is_dir() {
            return Ok(out);
        }
        let mut paths = Vec::new();
        for entry in walkdir::WalkDir::new(&dir).follow_links(false) {
            let entry = entry.map_err(|e| AppError::Io(e.into()))?;
            if !entry.file_type().is_file() {
                continue;
            }
            let Ok(rel) = entry.path().strip_prefix(&dir) else { continue };
            let path = rel
                .components()
                .map(|c| c.as_os_str().to_string_lossy())
                .collect::<Vec<_>>()
                .join("/");
            if path == STATE_FILE || path.ends_with(".part") {
                continue;
            }
            paths.push((path, entry.path().to_path_buf()));
        }
        let total = paths.len() as u64;
        for (i, (path, full)) in paths.into_iter().enumerate() {
            let (sha256, size) = download::hash_file_blocking_cancellable(&full, &cancel)?;
            out.push(LocalFile { path, size, sha256 });
            progress(i as u64 + 1, total);
        }
        Ok(out)
    })
    .await?
}

/// Whether `dir`'s volume supports hard links (exFAT / FAT32 don't; kept
/// files are then copied and need disk space too).
pub(super) async fn hard_links_supported(dir: PathBuf) -> bool {
    tokio::task::spawn_blocking(move || {
        let probe = dir.join(".titan-link-probe");
        let link = dir.join(".titan-link-probe-2");
        let _ = std::fs::remove_file(&link);
        let ok = std::fs::write(&probe, b"x").is_ok() && std::fs::hard_link(&probe, &link).is_ok();
        let _ = std::fs::remove_file(&probe);
        let _ = std::fs::remove_file(&link);
        ok
    })
    .await
    .unwrap_or(false)
}

pub(super) fn available_space(path: &Path) -> AppResult<u64> {
    Ok(fs4::available_space(path)?)
}

pub(super) async fn write_state(dir: &Path, local: &LocalPack) -> AppResult<()> {
    let tmp = dir.join(format!("{STATE_FILE}.tmp"));
    tokio::fs::write(&tmp, serde_json::to_vec_pretty(local)?).await?;
    fsutil::rename_retry_async(&tmp, &dir.join(STATE_FILE)).await?;
    Ok(())
}

/// How the disk tells two paths apart: Windows ignores case, so a file of a
/// pack that spells a folder two ways (`CoF`, `cof`) is found under the
/// spelling that was made first (titan#1541).
fn disk_name(path: &str) -> String {
    if cfg!(windows) {
        path.to_lowercase()
    } else {
        path.to_owned()
    }
}

/// Removes everything in `dir` that isn't one of `keep` (stale staging data).
pub(super) async fn prune(dir: PathBuf, keep: HashSet<String>) -> AppResult<()> {
    let keep: HashSet<String> = keep.iter().map(|path| disk_name(path)).collect();
    tokio::task::spawn_blocking(move || -> AppResult<()> {
        if !dir.is_dir() {
            return Ok(());
        }
        let mut dirs = Vec::new();
        for entry in walkdir::WalkDir::new(&dir).min_depth(1).contents_first(true) {
            let entry = entry.map_err(|e| AppError::Io(e.into()))?;
            let Ok(rel) = entry.path().strip_prefix(&dir) else { continue };
            let rel = rel
                .components()
                .map(|c| c.as_os_str().to_string_lossy())
                .collect::<Vec<_>>()
                .join("/");
            if entry.file_type().is_dir() {
                dirs.push(entry.path().to_path_buf());
            } else if !keep.contains(&disk_name(&rel)) {
                std::fs::remove_file(entry.path())?;
            }
        }
        for d in dirs {
            // Only succeeds when empty.
            let _ = std::fs::remove_dir(d);
        }
        Ok(())
    })
    .await?
}

pub(super) async fn remove_dir_if_exists(path: &Path) -> AppResult<()> {
    let path = path.to_path_buf();
    tokio::task::spawn_blocking(move || fsutil::remove_dir_if_exists(&path)).await?
}

/// A pack that is turned on only changes while TF2 is closed: the game has its
/// files open. New packs and ones that are turned off can go in any time.
pub(super) fn check_replace(target: &Path, disabled: bool, running: Running) -> AppResult<()> {
    if disabled || !target.is_dir() {
        Ok(())
    } else {
        check_closed(running)
    }
}

/// Atomic swap: target → old, staging → target, delete old. Renames retry
/// briefly while TF2 / antivirus hold files and fail with the path.
pub(super) async fn swap_into_place(staging: &Path, target: &Path, old: &Path) -> AppResult<()> {
    if let Some(parent) = target.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }
    if let Some(parent) = old.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }
    let had_target = tokio::fs::try_exists(target).await.unwrap_or(false);
    if had_target {
        // Leftover from an earlier run; the current install is in `target`.
        remove_dir_if_exists(old).await?;
        fsutil::rename_retry_async(target, old).await?;
    }
    if let Err(e) = fsutil::rename_retry_async(staging, target).await {
        if had_target {
            if let Err(rollback) = fsutil::rename_retry_async(old, target).await {
                // `put_back` (auto_update.rs) and the next install try again.
                log::error!("rollback failed: {rollback}");
            }
        }
        return Err(e);
    }
    // Only now that the new version is in place is the old copy dropped.
    if let Err(e) = remove_dir_if_exists(old).await {
        log::warn!("could not remove {}: {e}", old.display());
    }
    Ok(())
}
