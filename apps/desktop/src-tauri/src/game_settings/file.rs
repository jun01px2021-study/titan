//! `tf/cfg/titan-launcher.cfg`: the launcher's own config, with only the
//! cvars the player changed. It remembers in its comments what each one was
//! before, so nothing else has to be kept.
//!
//! TF2 saves most cvars in `config.cfg` when it closes, so a line that is
//! simply gone would leave the value behind. Undoing one therefore writes
//! the earlier value, once: the line goes when TF2 has taken it over.

use std::collections::BTreeMap;
use std::path::PathBuf;

use super::cfg::{self, Known};
use super::table::{self, Cvar};
use super::value::same;
use crate::error::AppResult;
use crate::fsutil;
use crate::tf2::Tf2Install;

/// As `exec` takes it, without `.cfg`.
pub const NAME: &str = "titan-launcher";

const HEAD: &str = "// Titan Launcher writes this file from Downloads, Game settings.
// Change them there: what you add here is lost. Your autoexec.cfg is never changed.
";
const WAS: &str = "// was ";
const BACK: &str = "// put back, after ";
const DONE: &str = "// put back at the last start, after ";

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Mark {
    /// The player's pick, and what the cvar was before it.
    Set { before: String },
    /// The value from before, over the launcher's own (`from`). `started`:
    /// a TF2 was started with it.
    Undo { from: Vec<String>, started: bool },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Line {
    pub value: String,
    pub mark: Mark,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Managed {
    pub(super) lines: BTreeMap<&'static str, Line>,
}

pub fn path(tf2: &Tf2Install) -> PathBuf {
    cfg::cfg_dir(tf2).join(format!("{NAME}.cfg"))
}

/// Safe between quotes in a config: such a value could only come from a
/// damaged file, but it must never turn into a command.
fn quoted(value: &str) -> String {
    let clean: String = value
        .chars()
        .filter(|c| *c != '"' && !c.is_control())
        .collect();
    format!("\"{clean}\"")
}

fn words(text: &str) -> Vec<String> {
    cfg::commands(text).into_iter().flatten().collect()
}

impl Mark {
    fn parse(line: &str) -> Option<Self> {
        if let Some(before) = line.strip_prefix(WAS) {
            return Some(Self::Set {
                before: words(before).into_iter().next()?,
            });
        }
        let (rest, started) = match line.strip_prefix(DONE) {
            Some(rest) => (rest, true),
            None => (line.strip_prefix(BACK)?, false),
        };
        Some(Self::Undo {
            from: words(rest),
            started,
        })
    }

    fn text(&self) -> String {
        match self {
            Self::Set { before } => format!("{WAS}{}", quoted(before)),
            Self::Undo { from, started } => {
                let from: Vec<String> = from.iter().map(|v| quoted(v)).collect();
                format!("{}{}", if *started { DONE } else { BACK }, from.join(" "))
            }
        }
    }
}

impl Managed {
    pub fn parse(text: &str) -> Self {
        let mut lines = BTreeMap::new();
        let mut mark = None;
        for line in text.lines().map(str::trim) {
            if line.starts_with("//") {
                mark = Mark::parse(line);
                continue;
            }
            let words = words(line);
            if let ([name, value], Some(mark)) = (words.as_slice(), mark.take()) {
                if let Some(cvar) = table::cvar(name) {
                    lines.insert(
                        cvar.name,
                        Line {
                            value: value.clone(),
                            mark,
                        },
                    );
                }
            }
        }
        Self { lines }
    }

    pub fn text(&self) -> String {
        let mut text = HEAD.to_owned();
        for (name, line) in &self.lines {
            text.push_str(&format!(
                "\n{}\n{name} {}\n",
                line.mark.text(),
                quoted(&line.value)
            ));
        }
        text
    }

    pub fn read(tf2: &Tf2Install) -> AppResult<Self> {
        let path = path(tf2);
        let text = cfg::text(&path).map_err(|e| fsutil::wrap("cannot read", &path, e))?;
        Ok(text.map(|text| Self::parse(&text)).unwrap_or_default())
    }

    /// In one step, so TF2 never sees half a file. No lines, no file.
    pub fn write(&self, tf2: &Tf2Install) -> AppResult<()> {
        let path = path(tf2);
        if self.is_empty() {
            return if path.exists() {
                fsutil::remove_file(&path)
            } else {
                Ok(())
            };
        }
        let dir = cfg::cfg_dir(tf2);
        std::fs::create_dir_all(&dir).map_err(|e| fsutil::wrap("cannot create", &dir, e))?;
        let new = path.with_extension("cfg.new");
        std::fs::write(&new, self.text()).map_err(|e| fsutil::wrap("cannot write", &new, e))?;
        fsutil::rename_retry(&new, &path).inspect_err(|_| {
            let _ = std::fs::remove_file(&new);
        })
    }

    pub fn is_empty(&self) -> bool {
        self.lines.is_empty()
    }

    pub fn is_set(&self, cvar: &Cvar) -> bool {
        self.lines
            .get(cvar.name)
            .is_some_and(|line| matches!(line.mark, Mark::Set { .. }))
    }

    /// What the cvar has once TF2 ran the file.
    pub fn value<'a>(&'a self, cvar: &Cvar, known: &'a Known) -> &'a str {
        self.lines
            .get(cvar.name)
            .map_or_else(|| known.value(cvar), |line| &line.value)
    }

    /// What it has once the player's pick is undone.
    pub fn before<'a>(&'a self, cvar: &Cvar, known: &'a Known) -> &'a str {
        match self.lines.get(cvar.name) {
            Some(Line {
                mark: Mark::Set { before },
                ..
            }) => before,
            _ => self.value(cvar, known),
        }
    }

    /// `running`: whether TF2 is open, as Steam notes it.
    pub fn set(&mut self, cvar: &'static Cvar, value: &str, known: &Known, running: Option<bool>) {
        // A pick made while an undo waits keeps what was there at first.
        let before = self.before(cvar, known).to_owned();
        if same(&before, value) {
            self.reset(cvar, known, running);
            return;
        }
        let line = Line {
            value: value.to_owned(),
            mark: Mark::Set { before },
        };
        self.lines.insert(cvar.name, line);
    }

    pub fn reset(&mut self, cvar: &'static Cvar, known: &Known, running: Option<bool>) {
        if !self.is_set(cvar) {
            return;
        }
        let Some(Line {
            value,
            mark: Mark::Set { before },
        }) = self.lines.remove(cvar.name)
        else {
            return;
        };
        let now = known.value(cvar);
        // Never played: there is nothing to put back.
        if !cvar.saved || (running != Some(true) && same(now, &before)) {
            return;
        }
        let mut from = vec![value];
        if !same(now, &before) && !same(now, &from[0]) {
            from.push(now.to_owned());
        }
        self.lines.insert(
            cvar.name,
            Line {
                value: before,
                mark: Mark::Undo {
                    from,
                    started: false,
                },
            },
        );
    }

    /// Drops what TF2 has put back, and what the player changed in TF2
    /// since. An open TF2 saves when it closes, so that waits.
    pub fn prune(&mut self, known: &Known, running: Option<bool>) {
        if running == Some(true) {
            return;
        }
        self.lines.retain(|name, line| {
            let (Some(cvar), Mark::Undo { from, started }) = (table::cvar(name), &line.mark) else {
                return true;
            };
            let now = known.value(cvar);
            !same(now, &line.value) && (!started || from.iter().any(|v| same(v, now)))
        });
    }

    /// TF2 is about to start with the file.
    pub fn started(&mut self) {
        for line in self.lines.values_mut() {
            if let Mark::Undo { started, .. } = &mut line.mark {
                *started = true;
            }
        }
    }
}
