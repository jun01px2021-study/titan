//! What an entry of `tf/custom` is and which files it holds, for the file
//! tree under its row on the Installations page. The files are read when a
//! row is opened, not with the list.

use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::State;

use super::detect::{is_chunk_of, vpk_dir_stem, vpk_files};
use super::dirs_for;
use super::legacy::BACKUP_PREFIX;
use crate::content::manifest::{LocalPack, PACK_PREFIX, STATE_FILE};
use crate::content::{mods, PackFile};
use crate::error::{AppError, AppResult};
use crate::fsutil;
use crate::state::AppState;
use crate::tf2::is_plain_name;

/// Where an entry comes from.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(tag = "kind", content = "name", rename_all = "snake_case")]
pub enum Origin {
    /// A pack from titan.tf.
    TitanPack(String),
    /// A HUD or mod installed from Downloads.
    Download(String),
    /// A mod installed from GameBanana.
    Gamebanana(String),
    /// Old Titan 2 DLC that the launcher moved aside.
    SetAside,
    /// Made by TF2 itself.
    Game,
    /// Anything else: put there by the player.
    Manual,
}

impl Origin {
    /// `paths`: the folder's files, lowercase.
    pub(super) fn of_folder(dir: &Path, name: &str, paths: &[String]) -> Self {
        let lower = name.to_ascii_lowercase();
        if let Some(key) = lower.strip_prefix(PACK_PREFIX) {
            if paths.iter().any(|path| path == STATE_FILE) {
                return mods::find(key).map_or_else(
                    || Self::TitanPack(pack_name(dir).unwrap_or_else(|| name.to_owned())),
                    |m| Self::Download(m.name.to_owned()),
                );
            }
        }
        if mods::gamebanana::sounds::kind_of(name).is_some() {
            if let Some(sound) = mods::gamebanana::sounds::placed::read(dir) {
                return Self::Gamebanana(sound.name);
            }
        }
        if lower.starts_with(BACKUP_PREFIX) {
            Self::SetAside
        } else if lower == "workshop" {
            Self::Game
        } else {
            Self::Manual
        }
    }

    /// The name it has where it comes from.
    pub(super) fn label(&self) -> Option<&str> {
        match self {
            Self::TitanPack(name) | Self::Download(name) | Self::Gamebanana(name) => Some(name),
            Self::SetAside | Self::Game | Self::Manual => None,
        }
    }

    /// TF2 writes its sound caches (`*.cache`) next to the mods.
    pub(super) fn of_file(name: &str) -> Self {
        if name.to_ascii_lowercase().ends_with(".cache") {
            Self::Game
        } else {
            Self::Manual
        }
    }
}

/// The name a pack was installed under.
fn pack_name(dir: &Path) -> Option<String> {
    let bytes = std::fs::read(dir.join(STATE_FILE)).ok()?;
    let pack: LocalPack = serde_json::from_slice(&bytes).ok()?;
    Some(pack.name).filter(|name| !name.is_empty())
}

/// Paths (entry + VPK chunks) that make up an entry.
///
/// `name` must be a plain name *and* exactly match an entry listed in `dir`
/// (so names Windows would normalise, like `...` → the folder itself, can
/// never select the folder). Symlinked entries are handled as links.
pub(super) fn entry_files(dir: &Path, name: &str) -> AppResult<Vec<PathBuf>> {
    if !is_plain_name(name) {
        return Err(AppError::UnsafePath(name.to_owned()));
    }
    let listed: Vec<(String, PathBuf)> = std::fs::read_dir(dir)
        .map(|read| {
            read.filter_map(Result::ok)
                .map(|e| (e.file_name().to_string_lossy().into_owned(), e.path()))
                .collect()
        })
        .unwrap_or_default();
    let Some((_, main)) = listed.iter().find(|(n, _)| n == name) else {
        return Err(AppError::NotFound(name.to_owned()));
    };
    let mut out = vec![main.clone()];
    if let Some(stem) = vpk_dir_stem(&name.to_ascii_lowercase()) {
        out.extend(
            listed
                .iter()
                .filter(|(file, _)| is_chunk_of(stem, file))
                .map(|(_, path)| path.clone()),
        );
    }
    Ok(out)
}

/// Every file in an entry: a folder's, or the ones inside a VPK.
fn contents(dir: &Path, name: &str) -> AppResult<Vec<PackFile>> {
    let Some(main) = entry_files(dir, name)?.into_iter().next() else {
        return Err(AppError::NotFound(name.to_owned()));
    };
    if !main.is_dir() {
        return if name.to_ascii_lowercase().ends_with(".vpk") {
            vpk_files(&main).map_err(|e| {
                log::debug!("cannot read VPK {name}: {e:?}");
                AppError::invalid(format!("{name} is not a readable VPK file."))
            })
        } else {
            let meta = std::fs::metadata(&main).map_err(|e| fsutil::wrap("cannot read", &main, e))?;
            Ok(vec![PackFile {
                path: name.to_owned(),
                size: meta.len(),
            }])
        };
    }
    // A folder that can't be opened is an error, not an empty one.
    std::fs::read_dir(&main).map_err(|e| fsutil::wrap("cannot read", &main, e))?;
    Ok(walkdir::WalkDir::new(&main)
        .follow_links(false)
        .into_iter()
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().is_file())
        .filter_map(|entry| {
            let rel = entry.path().strip_prefix(&main).ok()?;
            Some(PackFile {
                path: rel
                    .components()
                    .map(|c| c.as_os_str().to_string_lossy())
                    .collect::<Vec<_>>()
                    .join("/"),
                size: entry.metadata().map_or(0, |meta| meta.len()),
            })
        })
        .collect())
}

/// The files of one entry of `custom/` or `custom_disabled/`.
#[tauri::command]
pub async fn list_custom_entry_files(
    state: State<'_, AppState>,
    name: String,
    enabled: bool,
) -> AppResult<Vec<PackFile>> {
    let tf2 = state.tf2().await?;
    let (dir, _) = dirs_for(&tf2, enabled);
    tokio::task::spawn_blocking(move || contents(&dir, &name)).await?
}

#[cfg(test)]
mod tests {
    use super::super::detect::build_vpk;
    use super::*;

    fn write(path: &Path, data: &[u8]) {
        std::fs::create_dir_all(path.parent().expect("parent")).expect("mkdir");
        std::fs::write(path, data).expect("write");
    }

    fn sorted(mut files: Vec<PackFile>) -> Vec<(String, u64)> {
        files.sort_by(|a, b| a.path.cmp(&b.path));
        files.into_iter().map(|f| (f.path, f.size)).collect()
    }

    #[test]
    fn a_folder_lists_its_files_with_their_own_names() {
        let dir = tempfile::tempdir().expect("tempdir");
        write(&dir.path().join("temp/README.txt"), b"hello");
        write(&dir.path().join("temp/Materials/Vgui/Logo.vtf"), b"123");
        std::fs::create_dir_all(dir.path().join("temp/empty")).expect("mkdir");
        assert_eq!(
            sorted(contents(dir.path(), "temp").expect("files")),
            [("Materials/Vgui/Logo.vtf".to_owned(), 3), ("README.txt".to_owned(), 5)]
        );
        write(&dir.path().join("notes.txt"), b"hi");
        assert_eq!(
            sorted(contents(dir.path(), "notes.txt").expect("file")),
            [("notes.txt".to_owned(), 2)]
        );
    }

    #[test]
    fn a_vpk_lists_the_files_inside_it() {
        let dir = tempfile::tempdir().expect("tempdir");
        let vpk = build_vpk(2, &[("wav", "sound/ui", "hitsound"), ("txt", " ", "readme")]);
        write(&dir.path().join("hits_dir.vpk"), &vpk);
        write(&dir.path().join("hits_000.vpk"), b"data");
        assert_eq!(
            sorted(contents(dir.path(), "hits_dir.vpk").expect("files")),
            [("readme.txt".to_owned(), 2), ("sound/ui/hitsound.wav".to_owned(), 2)]
        );
        write(&dir.path().join("broken.vpk"), b"not a vpk at all");
        let error = contents(dir.path(), "broken.vpk").expect_err("broken");
        assert!(error.to_string().contains("broken.vpk is not a readable VPK"), "{error}");
    }

    #[test]
    fn only_listed_names_are_read() {
        let dir = tempfile::tempdir().expect("tempdir");
        let custom = dir.path().join("custom");
        write(&custom.join("hud/a.res"), b"a");
        write(&dir.path().join("secret.txt"), b"x");
        for bad in ["..", "...", "../secret.txt", "hud/a.res", ""] {
            assert!(matches!(contents(&custom, bad), Err(AppError::UnsafePath(_))), "{bad:?}");
        }
        assert!(matches!(contents(&custom, "missing"), Err(AppError::NotFound(_))));
    }

    #[test]
    fn says_where_an_entry_comes_from() {
        let dir = tempfile::tempdir().expect("tempdir");
        let state = |name: &str| {
            serde_json::to_vec(&LocalPack {
                key: "core".to_owned(),
                name: name.to_owned(),
                version: "1".to_owned(),
                tree_hash: String::new(),
                installed_at: 0,
                files: Vec::new(),
            })
            .expect("json")
        };
        write(&dir.path().join("titan-core").join(STATE_FILE), &state("Titan Core"));
        write(&dir.path().join("titan-maps").join(STATE_FILE), b"not json");
        let with_state = [STATE_FILE.to_owned()];
        let of = |name: &str, paths: &[String]| Origin::of_folder(&dir.path().join(name), name, paths);
        assert_eq!(of("titan-core", &with_state), Origin::TitanPack("Titan Core".to_owned()));
        assert_eq!(of("titan-maps", &with_state), Origin::TitanPack("titan-maps".to_owned()));
        let mysthud = mods::find("mysthud").expect("mysthud").name.to_owned();
        assert_eq!(of("titan-mysthud", &with_state), Origin::Download(mysthud));
        // The name alone is not enough.
        assert_eq!(of("titan-core", &[]), Origin::Manual);
        assert_eq!(of("other", &with_state), Origin::Manual);
        assert_eq!(of("_titan_backup_2026-12-11", &[]), Origin::SetAside);
        assert_eq!(of("workshop", &[]), Origin::Game);
        assert_eq!(of("temp", &[]), Origin::Manual);
        assert_eq!(Origin::of_file("_sound.cache"), Origin::Game);
        assert_eq!(Origin::of_file("hud.vpk"), Origin::Manual);
    }

    #[test]
    fn the_ui_reads_a_kind_and_a_name() {
        let json = |origin: Origin| serde_json::to_value(origin).expect("json");
        assert_eq!(
            json(Origin::TitanPack("Titan Core".to_owned())),
            serde_json::json!({ "kind": "titan_pack", "name": "Titan Core" })
        );
        assert_eq!(
            json(Origin::Gamebanana("Mod".to_owned())),
            serde_json::json!({ "kind": "gamebanana", "name": "Mod" })
        );
        assert_eq!(json(Origin::SetAside), serde_json::json!({ "kind": "set_aside" }));
    }
}
