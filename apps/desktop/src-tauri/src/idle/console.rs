//! TF2's own console log, while Idle mode's TF2 writes it (`-condebug`,
//! #1593): why a join failed, in one of a few known words.
//!
//! The file has the server's chat in it. Only a [`Why`] ever leaves here:
//! no line of the file is logged, shown or sent.

use std::fs::{self, File, OpenOptions};
use std::io::{Read, Seek, SeekFrom};
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::tf2::Tf2Install;

/// More than this from one idle TF2 is cut while it still runs.
const MOST: u64 = 2 * 1024 * 1024;
/// A join's lines are at the end.
const TAIL: u64 = 128 * 1024;

pub fn path(tf2: &Tf2Install) -> PathBuf {
    tf2.tf_dir.join("console.log")
}

/// The log, and how long it was before Idle mode's TF2.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Log {
    path: PathBuf,
    from: u64,
}

impl Log {
    pub fn at_its_end(path: PathBuf) -> Self {
        let from = fs::metadata(&path).map_or(0, |meta| meta.len());
        Self { path, from }
    }

    /// How much Idle mode's TF2 wrote. None in a file someone made shorter.
    fn added(&self) -> u64 {
        fs::metadata(&self.path).map_or(0, |meta| meta.len().saturating_sub(self.from))
    }

    /// Takes out what Idle mode's TF2 wrote, and nothing else.
    pub fn cut(&self) {
        if self.added() == 0 {
            return;
        }
        let done = OpenOptions::new().write(true).open(&self.path).and_then(|file| file.set_len(self.from));
        if let Err(e) = done {
            log::warn!("idle mode: cannot cut TF2's console log: {e}");
        }
    }

    pub fn keep_small(&self) {
        if self.added() > MOST {
            self.cut();
        }
    }

    pub fn why(&self) -> Option<Why> {
        let mut file = File::open(&self.path).ok()?;
        let len = file.metadata().ok()?.len();
        file.seek(SeekFrom::Start(self.from.max(len.saturating_sub(TAIL)))).ok()?;
        let mut bytes = Vec::new();
        file.take(TAIL).read_to_end(&mut bytes).ok()?;
        why(&String::from_utf8_lossy(&bytes))
    }
}

/// Why a server didn't take TF2.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Why {
    Full,
    Password,
    Banned,
    /// TF2 runs in a mode that VAC-secured servers refuse.
    Insecure,
    /// Steam doesn't vouch for the account.
    Steam,
    /// TF2 or the server is older than the other.
    Version,
    NoAnswer,
}

impl Why {
    /// In words the player can act on.
    pub fn text(self) -> &'static str {
        match self {
            Self::Full => "TF2 is open, but the server was full. Pick another one in the Play menu.",
            Self::Password => "TF2 is open, but the server asks for a password. Pick another one in the Play menu.",
            Self::Banned => "TF2 is open, but you are banned from that server. Pick another one in the Play menu.",
            Self::Insecure => {
                "TF2 is open in insecure mode, and the server refuses that. Take -insecure and -textmode out of TF2's launch options in Steam, then start Idle mode again."
            }
            Self::Steam => {
                "TF2 is open, but Steam didn't confirm your account to the server. Restart Steam, then start Idle mode again."
            }
            Self::Version => {
                "TF2 is open, but its version isn't the server's. Close TF2, let Steam update it, then start Idle mode again."
            }
            Self::NoAnswer => "TF2 is open, but the server didn't answer it. Open the Play menu to try again.",
        }
    }
}

/// How TF2's own lines start, in lower case. `Disconnect: ` may come first.
const KNOWN: &[(&str, Why)] = &[
    ("server is full", Why::Full),
    ("bad password", Why::Password),
    ("you have been banned", Why::Banned),
    ("you are banned", Why::Banned),
    ("you are in insecure mode", Why::Insecure),
    ("steam validation rejected", Why::Steam),
    ("no steam logon", Why::Steam),
    ("this server is using a newer protocol", Why::Version),
    ("this server is using an older protocol", Why::Version),
    ("connection failed after", Why::NoAnswer),
    ("server connection timed out", Why::NoAnswer),
];

/// The last reason since TF2 last tried a server. Only the start of a line
/// counts: chat starts with a player's name.
fn why(text: &str) -> Option<Why> {
    let mut last = None;
    for line in text.lines() {
        let line = line.trim().to_ascii_lowercase();
        if line.starts_with("connecting to") {
            last = None;
            continue;
        }
        let line = line.strip_prefix("disconnect: ").unwrap_or(&line);
        if let Some((_, why)) = KNOWN.iter().find(|(start, _)| line.starts_with(start)) {
            last = Some(*why);
        }
    }
    last
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_last_try_says_why() {
        assert_eq!(why("Connecting to 203.0.113.10:27015...\nServer is full.\n"), Some(Why::Full));
        assert_eq!(why("Disconnect: You have been banned from this server.\r\n"), Some(Why::Banned));
        assert_eq!(why("Connection failed after 4 retries.\n"), Some(Why::NoAnswer));
        assert_eq!(why("Server is full.\nConnecting to 203.0.113.11:27015...\n"), None, "a new try");
        assert_eq!(why("Loading map\n"), None);
    }

    #[test]
    fn chat_is_no_reason() {
        assert_eq!(why("someone :  server is full\n*DEAD* someone :  Bad password\n"), None);
        assert_eq!(why("someone left the game (Server is full)\n"), None);
    }

    #[test]
    fn reads_only_what_idle_mode_wrote() {
        let dir = tempfile::tempdir().expect("dir");
        let path = dir.path().join("console.log");
        fs::write(&path, "Server is full.\n").expect("log");
        let log = Log::at_its_end(path.clone());
        assert_eq!(log.why(), None);
        fs::write(&path, "Server is full.\nBad password.\n").expect("log");
        assert_eq!(log.why(), Some(Why::Password));
        log.keep_small();
        assert!(log.added() > 0, "a short log stays while TF2 runs");
        log.cut();
        assert_eq!(fs::read_to_string(&path).expect("log"), "Server is full.\n");
        // A log the player emptied meanwhile stays as it is.
        fs::write(&path, "").expect("log");
        log.cut();
        assert_eq!(fs::metadata(&path).expect("log").len(), 0);
    }
}
