//! The zip titan.tf answers with: one folder that is a whole HUD. It is read
//! into memory and checked before any of it is written.

use std::collections::HashSet;
use std::io::{Cursor, Read};
use std::path::Path;

use crate::custom::huds::is_full_hud;
use crate::error::{AppError, AppResult};
use crate::tf2::is_plain_name;

const MAX_FILES: usize = 2000;
const MAX_UNPACKED: u64 = 64 * 1024 * 1024;

pub struct Unpacked {
    pub folder: String,
    /// Paths in the folder, and what is in them.
    files: Vec<(String, Vec<u8>)>,
}

fn unusable() -> AppError {
    AppError::invalid("titan.tf sent a HUD that can't be used. Try again.")
}

/// A name as titan.tf makes them: `my-hud`.
fn is_folder(name: &str) -> bool {
    name.len() <= 64
        && name.starts_with(|c: char| c.is_ascii_alphanumeric())
        && name.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
        && is_plain_name(name)
}

impl Unpacked {
    pub fn read(zip: &[u8]) -> AppResult<Self> {
        let mut zip = zip::ZipArchive::new(Cursor::new(zip)).map_err(|_| unusable())?;
        if zip.len() > MAX_FILES {
            return Err(unusable());
        }
        let mut folder: Option<String> = None;
        let mut files = Vec::new();
        let mut seen = HashSet::new();
        let mut left = MAX_UNPACKED;
        for i in 0..zip.len() {
            let mut file = zip.by_index(i).map_err(|_| unusable())?;
            if file.is_dir() {
                continue;
            }
            let path = file.name().map_err(|_| unusable())?.into_owned();
            let (top, rest) = path.split_once('/').ok_or_else(unusable)?;
            let inside = rest.split('/').all(|part| is_plain_name(part) && !part.starts_with('.'));
            let same = folder.as_deref().is_none_or(|folder| folder == top);
            let fresh = seen.insert(rest.to_lowercase());
            if !(inside && same && fresh && is_folder(top) && file.is_file()) || file.is_symlink() {
                return Err(unusable());
            }
            let mut data = Vec::new();
            file.by_ref().take(left + 1).read_to_end(&mut data)?;
            left = left.checked_sub(data.len() as u64).ok_or_else(unusable)?;
            files.push((rest.to_owned(), data));
            folder.get_or_insert_with(|| top.to_owned());
        }
        let paths: Vec<String> = seen.into_iter().collect();
        match folder {
            Some(folder) if is_full_hud(&paths) => Ok(Self { folder, files }),
            _ => Err(unusable()),
        }
    }

    /// Writes the HUD's files into `dir`, which isn't there yet.
    pub fn write(&self, dir: &Path) -> AppResult<()> {
        for (path, data) in &self.files {
            let to = path.split('/').fold(dir.to_path_buf(), |to, part| to.join(part));
            if let Some(parent) = to.parent() {
                std::fs::create_dir_all(parent)?;
            }
            std::fs::write(to, data)?;
        }
        Ok(())
    }
}
