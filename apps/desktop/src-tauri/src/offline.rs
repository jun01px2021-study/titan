//! Offline mode (#1380): the launcher knows whether titan.tf can be reached,
//! shows what it last knew while it can't, and comes back by itself.
//!
//! - Answers worth keeping (servers, packs, the account) are saved as files in
//!   `offline/` next to the settings, see `api::get_kept`. Account data has its
//!   own folder there and goes at sign-out.
//! - One watcher asks `${site}/readyz` when a request suggests the state
//!   changed, and every few seconds while titan.tf is out of reach. Every
//!   change goes to the UI as [`EVENT_CONNECTION`].

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::{watch, Notify};

use crate::error::{AppError, AppResult};
use crate::state::AppState;

/// Every change of [`Connection`], with the whole of it as payload.
pub const EVENT_CONNECTION: &str = "connection://changed";
/// The list whose saved copy dates what is shown offline.
pub const SERVERS_PATH: &str = "/servers";

/// How long titan.tf gets to say it is up.
const PROBE_TIMEOUT: Duration = Duration::from_secs(5);
/// A quick failure (Wi-Fi changing over) is checked again after this.
const SECOND_LOOK: Duration = Duration::from_millis(1500);
/// Never more than one check in this time on its own.
const SPACING: Duration = Duration::from_secs(2);
/// Waits between checks while titan.tf is out of reach; the last one repeats.
const RETRY_AFTER: [Duration; 3] = [Duration::from_secs(5), Duration::from_secs(10), Duration::from_secs(15)];
/// Saved answers not refreshed for this long are deleted at start.
const KEEP_FOR: Duration = Duration::from_secs(60 * 24 * 60 * 60);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Reach {
    Online,
    /// No answer at all: no internet, or titan.tf is gone.
    Offline,
    /// Something answered that titan.tf isn't working.
    Down,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Connection {
    pub state: Reach,
    /// When the saved server list was last fresh (ms); none while online.
    pub updated_at: Option<u64>,
}

/// Where an answer may be saved.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Keep {
    /// The same for everyone.
    Public,
    /// Only for the session that asked.
    Account,
}

pub struct Offline {
    /// None: nothing is saved (tests without a settings folder).
    dir: Option<PathBuf>,
    status: watch::Sender<Connection>,
    /// A request saw something else than the current state says.
    suspect: Notify,
}

impl Offline {
    pub fn new(settings_path: &Path) -> Self {
        let dir = settings_path
            .parent()
            .filter(|parent| !parent.as_os_str().is_empty())
            .map(|parent| parent.join("offline"));
        let online = Connection { state: Reach::Online, updated_at: None };
        Self { dir, status: watch::Sender::new(online), suspect: Notify::new() }
    }

    pub fn now(&self) -> Connection {
        *self.status.borrow()
    }

    pub fn is_online(&self) -> bool {
        self.now().state == Reach::Online
    }

    /// Ends once there is no connection at all; never while there is one.
    pub async fn unreachable(&self) {
        let mut status = self.status.subscribe();
        if status.wait_for(|now| now.state == Reach::Offline).await.is_err() {
            std::future::pending::<()>().await;
        }
    }

    /// Ends the next time titan.tf is back after being out of reach.
    pub async fn back_online(&self) {
        let mut status = self.status.subscribe();
        let gone = status.wait_for(|now| now.state != Reach::Online).await.is_ok();
        if !gone || status.wait_for(|now| now.state == Reach::Online).await.is_err() {
            std::future::pending::<()>().await;
        }
    }

    /// Tells the watcher when an answer from titan.tf doesn't fit the state.
    pub fn note<T>(&self, answer: &AppResult<T>) {
        let odd = match answer {
            Err(AppError::Offline) => false,
            Err(e) if e.is_unreachable() => self.is_online(),
            _ => !self.is_online(),
        };
        if odd {
            self.suspect();
        }
    }

    /// Has the watcher check now: something else than an answer from titan.tf
    /// says that the state changed, such as a download that was cut off.
    pub fn suspect(&self) {
        self.suspect.notify_one();
    }

    /// The file an answer is saved in. `cookie` ties account data to the
    /// session that asked, so another account never sees it.
    pub fn file(&self, origin: &str, path: &str, cookie: Option<&str>) -> Option<PathBuf> {
        let mut hash = Sha256::new();
        for part in [origin, path, cookie.unwrap_or_default()] {
            hash.update(part.as_bytes());
            hash.update(b"\n");
        }
        let name = format!("{}.json", hex::encode(hash.finalize()));
        let dir = self.dir.as_ref()?;
        Some(if cookie.is_some() { dir.join("account").join(name) } else { dir.join(name) })
    }

    /// Saves an answer; a failure costs only the offline copy.
    pub async fn save(&self, file: &Path, body: &[u8]) {
        static NEXT: AtomicU64 = AtomicU64::new(0);
        let temp = file.with_extension(format!("{}.tmp", NEXT.fetch_add(1, Ordering::Relaxed)));
        if let Err(e) = write_whole(file, &temp, body).await {
            log::info!("cannot save an answer for offline use: {e}");
            let _ = tokio::fs::remove_file(&temp).await;
        }
    }

    /// Deletes what was saved for the signed-in account.
    pub async fn forget_account(&self) {
        if let Some(dir) = &self.dir {
            let _ = tokio::fs::remove_dir_all(dir.join("account")).await;
        }
    }

    /// Deletes saved answers nothing refreshed in a long time.
    async fn tidy(&self) {
        let Some(dir) = self.dir.clone() else { return };
        for dir in [dir.join("account"), dir] {
            let Ok(mut entries) = tokio::fs::read_dir(&dir).await else { continue };
            while let Ok(Some(entry)) = entries.next_entry().await {
                let Ok(meta) = entry.metadata().await else { continue };
                let old = meta.modified().ok().and_then(|at| at.elapsed().ok()).is_some_and(|age| age > KEEP_FOR);
                if meta.is_file() && old {
                    let _ = tokio::fs::remove_file(entry.path()).await;
                }
            }
        }
    }

    /// Sets the state; true when it changed.
    fn set(&self, now: Connection) -> bool {
        self.status.send_if_modified(|before| {
            let changed = before.state != now.state;
            if changed {
                *before = now;
            }
            changed
        })
    }
}

/// Writes `file` through `temp`, so a cut-off write never leaves half of it.
async fn write_whole(file: &Path, temp: &Path, body: &[u8]) -> std::io::Result<()> {
    if let Some(parent) = file.parent() {
        tokio::fs::create_dir_all(parent).await?;
    }
    tokio::fs::write(temp, body).await?;
    tokio::fs::rename(temp, file).await
}

/// When a saved file was written, in ms.
async fn saved_at(file: &Path) -> Option<u64> {
    let modified: SystemTime = tokio::fs::metadata(file).await.ok()?.modified().ok()?;
    let since = modified.duration_since(UNIX_EPOCH).ok()?;
    u64::try_from(since.as_millis()).ok()
}

/// Asks titan.tf once whether it works.
async fn ask(state: &AppState) -> Reach {
    let origin = state.settings.read().await.site_origin();
    let request = state.http.get(format!("{origin}/readyz")).timeout(PROBE_TIMEOUT);
    match request.send().await {
        Ok(answer) if answer.status().is_server_error() => Reach::Down,
        Ok(_) => Reach::Online,
        Err(_) => Reach::Offline,
    }
}

/// Saves what a check found and tells the UI. Back online, the favourites and
/// settings changed meanwhile go to the account.
async fn apply(app: &AppHandle, state: &AppState, reach: Reach) -> bool {
    let updated_at = if reach == Reach::Online {
        None
    } else {
        let origin = state.settings.read().await.site_origin();
        match state.offline.file(&origin, SERVERS_PATH, None) {
            Some(file) => saved_at(&file).await,
            None => None,
        }
    };
    let now = Connection { state: reach, updated_at };
    if !state.offline.set(now) {
        return false;
    }
    log::info!("titan.tf: {reach:?}");
    let _ = app.emit(EVENT_CONNECTION, now);
    if reach == Reach::Online {
        crate::favorite_sync::spawn(app, true);
        crate::account_settings::spawn(app, true);
    }
    true
}

/// Checks right now, for the Retry buttons and before a sign-in.
pub async fn check_now(app: &AppHandle, state: &AppState) -> Connection {
    let reach = ask(state).await;
    if apply(app, state, reach).await {
        // The watcher waits differently online and offline.
        state.offline.suspect.notify_one();
    }
    state.offline.now()
}

pub fn spawn_watch(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let state = app.state::<AppState>();
        state.offline.tidy().await;
        let mut misses = 0_usize;
        loop {
            let asked = Instant::now();
            let mut reach = ask(&state).await;
            if reach != Reach::Online && state.offline.is_online() && asked.elapsed() < SPACING {
                tokio::time::sleep(SECOND_LOOK).await;
                reach = ask(&state).await;
            }
            apply(&app, &state, reach).await;
            tokio::time::sleep(SPACING).await;
            if reach == Reach::Online {
                misses = 0;
                state.offline.suspect.notified().await;
            } else {
                let wait = RETRY_AFTER[misses.min(RETRY_AFTER.len() - 1)];
                misses += 1;
                let _ = tokio::time::timeout(wait - SPACING, state.offline.suspect.notified()).await;
            }
        }
    });
}

/// Whether titan.tf can be reached; `check` asks it now.
#[tauri::command]
pub async fn connection_status(app: AppHandle, state: State<'_, AppState>, check: bool) -> AppResult<Connection> {
    if check {
        return Ok(check_now(&app, &state).await);
    }
    Ok(state.offline.now())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn unreachable_answer() -> AppResult<()> {
        Err(AppError::Api { status: 503, code: "HTTP_503".into(), message: String::new() })
    }

    #[tokio::test]
    async fn only_answers_that_disagree_raise_a_check() {
        let offline = Offline::new(Path::new("settings.json"));
        let raised = || async { tokio::time::timeout(Duration::from_millis(20), offline.suspect.notified()).await.is_ok() };
        offline.note(&Ok(()));
        assert!(!raised().await, "an answer while online");
        offline.note(&unreachable_answer());
        assert!(raised().await, "no answer while online");
        assert!(offline.set(Connection { state: Reach::Offline, updated_at: None }));
        offline.note(&unreachable_answer());
        offline.note::<()>(&Err(AppError::Offline));
        assert!(!raised().await, "still offline");
        offline.note(&Ok(()));
        assert!(raised().await, "an answer while offline");
    }

    #[tokio::test]
    async fn waits_end_with_the_state() {
        let offline = Offline::new(Path::new("settings.json"));
        let soon = Duration::from_millis(20);
        assert!(tokio::time::timeout(soon, offline.unreachable()).await.is_err());
        assert!(offline.set(Connection { state: Reach::Offline, updated_at: Some(1) }));
        assert!(!offline.set(Connection { state: Reach::Offline, updated_at: Some(2) }), "no change");
        assert!(tokio::time::timeout(soon, offline.unreachable()).await.is_ok());
        assert!(tokio::time::timeout(soon, offline.back_online()).await.is_err());
    }

    #[tokio::test]
    async fn account_answers_go_at_sign_out() {
        let dir = tempfile::tempdir().expect("tempdir");
        let offline = Offline::new(&dir.path().join("settings.json"));
        let public = offline.file("https://titan.tf", "/servers", None).expect("file");
        let mine = offline.file("https://titan.tf", "/core/me", Some("a=1")).expect("file");
        assert_ne!(mine, offline.file("https://titan.tf", "/core/me", Some("a=2")).expect("file"));
        offline.save(&public, b"{}").await;
        offline.save(&mine, b"{}").await;
        assert!(mine.is_file() && saved_at(&public).await.is_some());
        offline.forget_account().await;
        assert!(!mine.exists() && public.is_file());
    }

    #[test]
    fn nothing_is_saved_without_a_settings_folder() {
        assert!(Offline::new(Path::new("settings.json")).file("o", "/servers", None).is_none());
    }
}
