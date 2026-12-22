//! The files of one download, for its page.

use serde::Serialize;
use tauri::State;

use super::manifest::{is_valid_key, LocalFile, ManifestFile};
use super::{fetch_manifest, mods, pictures, read_local, PackPaths};
use crate::error::{AppError, AppResult};
use crate::state::AppState;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct PackFile {
    pub path: String,
    pub size: u64,
}

impl From<LocalFile> for PackFile {
    fn from(file: LocalFile) -> Self {
        Self {
            path: file.path,
            size: file.size,
        }
    }
}

impl From<ManifestFile> for PackFile {
    fn from(file: ManifestFile) -> Self {
        Self {
            path: file.path,
            size: file.size,
        }
    }
}

/// What is installed, or what an install would bring.
pub async fn files_of(state: &AppState, key: &str) -> AppResult<Vec<PackFile>> {
    let dir = match pictures::installed_dir(state, key).await {
        Ok(dir) => Some(dir),
        Err(_) => state
            .tf2()
            .await
            .ok()
            .map(|tf2| PackPaths::new(&tf2, key).current().0.to_path_buf()),
    };
    if let Some(dir) = dir {
        if let Some(local) = read_local(&dir).await.filter(|l| l.key == key) {
            return Ok(local.files.into_iter().map(PackFile::from).collect());
        }
    }
    match mods::find(key) {
        Some(m) => mods::files(state, m).await,
        None => {
            let manifest = fetch_manifest(state, key).await?.value;
            Ok(manifest.files.into_iter().map(PackFile::from).collect())
        }
    }
}

#[tauri::command]
pub async fn list_pack_files(state: State<'_, AppState>, key: String) -> AppResult<Vec<PackFile>> {
    if !is_valid_key(&key) {
        return Err(AppError::invalid("invalid pack key"));
    }
    files_of(&state, &key).await
}
