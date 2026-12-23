//! The sounds in use: Titan's own folder of each kind with its record, and
//! what else in `tf/custom` brings the same file.

use std::path::Path;

use serde::{Deserialize, Serialize};

use super::{install, list, Kind};
use crate::custom::park;
use crate::error::AppResult;
use crate::steam::running::{check_closed, Running};
use crate::tf2::Tf2Install;

pub const RECORD_FILE: &str = ".titan-sound.json";
const MAX_RECORD: u64 = 64 * 1024;

/// What Titan remembers about a sound, in the sound's own folder.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Placed {
    pub id: u64,
    pub name: String,
    pub author: String,
    #[serde(default)]
    pub licence: String,
    /// Which sound of the download it is.
    pub file_name: String,
    pub installed_at: u64,
    /// Made from `id`: the file is in the player's folder, where anything
    /// could be in it.
    #[serde(default, skip_deserializing)]
    pub url: String,
}

/// The sound in `dir`, when Titan put one there.
pub fn read(dir: &Path) -> Option<Placed> {
    let path = dir.join(RECORD_FILE);
    if std::fs::metadata(&path).ok()?.len() > MAX_RECORD {
        return None;
    }
    let mut placed: Placed = serde_json::from_slice(&std::fs::read(path).ok()?).ok()?;
    placed.url = list::page_url(placed.id);
    (placed.id > 0 && !placed.name.is_empty()).then_some(placed)
}

/// Something in `tf/custom` that brings the sound.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry {
    pub name: String,
    /// What the player knows it as.
    pub label: String,
    pub mine: bool,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub kind: Kind,
    pub mine: Option<Placed>,
    /// Titan's sound is turned off on the Installations page.
    pub off: bool,
    /// Everything turned on that brings the file, as TF2 looks through them:
    /// it plays the first one. With none it plays its own.
    pub entries: Vec<Entry>,
}

pub fn statuses(tf2: &Tf2Install) -> Vec<Status> {
    let enabled = park::enabled_entries(tf2);
    let status = |kind: Kind| {
        let paths = install::paths(tf2, kind);
        let (dir, off) = paths.current();
        let path = kind.path();
        let brings = enabled.iter().filter(|entry| entry.paths.contains(&path));
        Status {
            kind,
            mine: read(dir),
            off,
            entries: brings
                .map(|entry| Entry {
                    name: entry.name.clone(),
                    label: entry.label.clone(),
                    mine: super::kind_of(&entry.name) == Some(kind),
                })
                .collect(),
        }
    };
    Kind::ALL.into_iter().map(status).collect()
}

/// Deletes Titan's sound, turned on or off, and nothing else.
pub fn remove(tf2: &Tf2Install, kind: Kind, running: Running) -> AppResult<()> {
    check_closed(running)?;
    for dir in [&tf2.custom_dir, &tf2.disabled_dir()] {
        if dir.join(kind.folder()).try_exists()? {
            park::delete_entry(tf2, dir, kind.folder())?;
        }
    }
    Ok(())
}
