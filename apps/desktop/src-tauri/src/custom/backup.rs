//! Zip backup / restore of `tf/custom` (+ `tf/custom_disabled`). The restore itself: [`restore`].

mod restore;

use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;
use tauri::{AppHandle, Emitter, State};

use self::restore::restore_blocking;
use super::archive;
use crate::error::AppResult;
use crate::state::AppState;
use crate::steam::running;
use crate::tf2::{Tf2Install, CUSTOM_DIR, DISABLED_DIR};

pub const EVENT_BACKUP: &str = "custom://backup";
const MARKER: &str = "titan-backup.json";

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupProgress {
    pub files_done: u64,
    pub files_total: u64,
    pub restoring: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupInfo {
    pub path: PathBuf,
    pub name: String,
    pub size: u64,
    pub created: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RestoreReport {
    pub files: u64,
    /// Where the previous folders were moved (kept for safety).
    pub previous: Option<PathBuf>,
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or_default()
}

fn backups_dir(app: &AppHandle) -> AppResult<PathBuf> {
    Ok(crate::portable::data_dir(app)?.join("backups"))
}

fn collect(tf_dir: &Path, include_titan: bool) -> Vec<(PathBuf, String)> {
    let mut out = Vec::new();
    for top in [CUSTOM_DIR, DISABLED_DIR] {
        let root = tf_dir.join(top);
        for entry in walkdir::WalkDir::new(&root)
            .follow_links(false)
            .into_iter()
            .filter_entry(|e| {
                include_titan
                    || e.depth() != 1
                    || !e.file_name().to_string_lossy().starts_with(crate::content::manifest::PACK_PREFIX)
            })
            .filter_map(Result::ok)
        {
            if !entry.file_type().is_file() {
                continue;
            }
            if let Ok(rel) = entry.path().strip_prefix(tf_dir) {
                let name = rel
                    .components()
                    .map(|c| c.as_os_str().to_string_lossy())
                    .collect::<Vec<_>>()
                    .join("/");
                out.push((entry.path().to_path_buf(), name));
            }
        }
    }
    out
}

fn write_zip(
    tf2: &Tf2Install,
    dest: &Path,
    include_titan: bool,
    progress: impl Fn(u64, u64),
) -> AppResult<u64> {
    let files = collect(&tf2.tf_dir, include_titan);
    let total = files.len() as u64;
    let marker = serde_json::json!({
        "app": "titan-desktop",
        "version": env!("CARGO_PKG_VERSION"),
        "createdAt": now_secs(),
        "files": total,
        "includesTitanPacks": include_titan,
    });
    let marker = serde_json::to_vec_pretty(&marker)?;
    archive::write(dest, &files, Some((MARKER, marker)), progress)?;
    Ok(total)
}

/// Writes a zip of the custom folders. `dest` defaults to the app's backups
/// folder. Titan packs are skipped unless `includeTitanPacks` (re-downloadable).
#[tauri::command]
pub async fn backup_custom_folder(
    app: AppHandle,
    state: State<'_, AppState>,
    dest: Option<PathBuf>,
    include_titan_packs: Option<bool>,
) -> AppResult<BackupInfo> {
    let tf2 = state.tf2().await?;
    let _guard = state.begin_job(crate::state::JOB_BACKUP)?;
    let dest = match dest {
        Some(path) => archive::check_dest(&path).map(|()| path)?,
        None => backups_dir(&app)?.join(format!("custom-{}.zip", now_secs())),
    };
    if let Some(parent) = dest.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }
    let include = include_titan_packs.unwrap_or(false);
    let emitter = app.clone();
    let path = dest.clone();
    tokio::task::spawn_blocking(move || {
        write_zip(&tf2, &path, include, |files_done, files_total| {
            let _ = emitter.emit(
                EVENT_BACKUP,
                BackupProgress {
                    files_done,
                    files_total,
                    restoring: false,
                },
            );
        })
    })
    .await??;
    let size = tokio::fs::metadata(&dest).await?.len();
    log::info!("backup written to {}", dest.display());
    Ok(BackupInfo {
        name: dest
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default(),
        path: dest,
        size,
        created: now_secs(),
    })
}

#[tauri::command]
pub async fn list_backups(app: AppHandle) -> AppResult<Vec<BackupInfo>> {
    let dir = backups_dir(&app)?;
    let mut out = Vec::new();
    let Ok(mut read) = tokio::fs::read_dir(&dir).await else {
        return Ok(out);
    };
    while let Ok(Some(entry)) = read.next_entry().await {
        let name = entry.file_name().to_string_lossy().into_owned();
        if !name.ends_with(".zip") {
            continue;
        }
        let Ok(meta) = entry.metadata().await else { continue };
        out.push(BackupInfo {
            path: entry.path(),
            name,
            size: meta.len(),
            created: meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or_default(),
        });
    }
    out.sort_by_key(|b| std::cmp::Reverse(b.created));
    Ok(out)
}

#[tauri::command]
pub async fn restore_custom_backup(app: AppHandle, state: State<'_, AppState>, path: PathBuf) -> AppResult<RestoreReport> {
    let tf2 = state.tf2().await?;
    let _guard = state.begin_job(crate::state::JOB_BACKUP)?;
    let emitter = app.clone();
    let report = tokio::task::spawn_blocking(move || {
        // It brings back the HUDs of the backup.
        running::check_closed(running::tf2_running)?;
        restore_blocking(&tf2, &path, |files_done, files_total| {
            let _ = emitter.emit(
                EVENT_BACKUP,
                BackupProgress {
                    files_done,
                    files_total,
                    restoring: true,
                },
            );
        })
    })
    .await??;
    log::info!("restored {} files", report.files);
    Ok(report)
}

#[cfg(test)]
mod tests;
