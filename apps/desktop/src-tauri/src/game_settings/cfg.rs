//! Reads TF2's config files the way its console does, for the few cvars in
//! the [`table`](super::table). Nothing here writes.

use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::path::{Path, PathBuf};

use super::table::{self, Cvar};
use crate::tf2::Tf2Install;

/// A config is a few KB; this is far past any real one.
const MAX_BYTES: u64 = 2 * 1024 * 1024;

pub fn cfg_dir(tf2: &Tf2Install) -> PathBuf {
    tf2.tf_dir.join("cfg")
}

/// The file's text, or `None` when it isn't there. TF2 doesn't mind other
/// encodings, so neither does this.
pub fn text(path: &Path) -> std::io::Result<Option<String>> {
    let file = match std::fs::File::open(path) {
        Ok(file) => file,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e),
    };
    let mut bytes = Vec::new();
    file.take(MAX_BYTES).read_to_end(&mut bytes)?;
    Ok(Some(String::from_utf8_lossy(&bytes).into_owned()))
}

/// The commands of one line, each as its words: `;` ends a command and `//`
/// the line, except inside quotes.
pub fn commands(line: &str) -> Vec<Vec<String>> {
    let mut commands = Vec::new();
    let mut words: Vec<String> = Vec::new();
    let mut word = String::new();
    let mut chars = line.chars().peekable();
    let end = |word: &mut String, words: &mut Vec<String>| {
        if !word.is_empty() {
            words.push(std::mem::take(word));
        }
    };
    while let Some(c) = chars.next() {
        match c {
            '"' => {
                end(&mut word, &mut words);
                // An empty value counts: `cl_crosshair_file ""`.
                words.push(chars.by_ref().take_while(|c| *c != '"').collect());
            }
            ';' => {
                end(&mut word, &mut words);
                commands.push(std::mem::take(&mut words));
            }
            '/' if chars.peek() == Some(&'/') => break,
            c if c.is_whitespace() => end(&mut word, &mut words),
            c => word.push(c),
        }
    }
    end(&mut word, &mut words);
    commands.push(words);
    commands.retain(|words| !words.is_empty());
    commands
}

/// The table's cvars a config sets, by name; the last line wins.
pub fn values(text: &str) -> HashMap<&'static str, String> {
    text.lines()
        .flat_map(commands)
        .filter_map(|words| {
            let cvar = table::cvar(&words.first()?.to_ascii_lowercase())?;
            Some((cvar.name, words.get(1)?.clone()))
        })
        .collect()
}

/// What TF2 is set to without the launcher's file.
#[derive(Default)]
pub struct Known {
    values: HashMap<&'static str, String>,
    /// Cvars the player's own `autoexec.cfg` sets.
    pub autoexec: HashSet<&'static str>,
}

/// Every `autoexec.cfg` TF2 may run: its own folder's, then the ones in
/// `tf/custom`, which come before it. The first by name is last here.
fn autoexecs(tf2: &Tf2Install) -> Vec<PathBuf> {
    let mut mods: Vec<PathBuf> = std::fs::read_dir(&tf2.custom_dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .collect();
    mods.sort_by(|a, b| b.cmp(a));
    std::iter::once(cfg_dir(tf2))
        .chain(mods.into_iter().map(|dir| dir.join("cfg")))
        .map(|dir| dir.join("autoexec.cfg"))
        .filter(|path| path.is_file())
        .collect()
}

impl Known {
    /// An `autoexec.cfg` that can't be read only costs its note on the page;
    /// `config.cfg` has to be right, since undoing goes by it.
    pub fn read(tf2: &Tf2Install) -> std::io::Result<Self> {
        let mut known = Self::default();
        for path in autoexecs(tf2) {
            match text(&path) {
                Ok(found) => known.values.extend(values(&found.unwrap_or_default())),
                Err(e) => log::warn!("game settings: cannot read {}: {e}", path.display()),
            }
        }
        known.autoexec = known.values.keys().copied().collect();
        // Saved when TF2 closed, so with what the autoexec did already in it.
        let config = text(&cfg_dir(tf2).join("config.cfg"))?.unwrap_or_default();
        known.values.extend(values(&config));
        Ok(known)
    }

    pub fn value(&self, cvar: &Cvar) -> &str {
        self.values
            .get(cvar.name)
            .map_or(cvar.default, String::as_str)
    }
}
