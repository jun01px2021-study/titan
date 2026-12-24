//! Tells titan.tf which Titan packs are turned on in this TF2, and in which
//! version (#1442). A game server can't see a player's files, so it asks
//! titan.tf when the player joins and tells them what to update.
//!
//! Only names and versions of Titan's own packs are sent, to the player's own
//! account. Nothing is sent signed out, or while nothing changed.

use std::path::Path;
use std::time::{Duration, Instant, SystemTime};

use reqwest::Method;
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use super::manifest::{LocalPack, PACK_PREFIX, STATE_FILE};
use super::{local_packs, mods};
use crate::api;
use crate::auth::has_session_for_site;
use crate::state::{AppState, Session};

const PATH: &str = "/core/launcher-packs";
/// How soon an installed, updated or removed pack is noticed.
const TICK: Duration = Duration::from_secs(60);
/// titan.tf forgets a report after 30 days; the launcher can stay open longer.
const AGAIN: Duration = Duration::from_secs(24 * 60 * 60);
/// After a report that did not arrive.
const RETRY: Duration = Duration::from_secs(5 * 60);
/// The most packs and the longest version titan.tf takes.
const MAX_PACKS: usize = 100;
const MAX_VERSION: usize = 40;

/// When the state file of each turned on pack was written: it is written anew
/// with every install and update, so the packs are only read after a change.
type Marks = Vec<(String, Option<SystemTime>)>;

fn marks(custom: &Path) -> Marks {
    let Ok(entries) = std::fs::read_dir(custom) else { return Vec::new() };
    let mut marks: Marks = entries
        .filter_map(Result::ok)
        .filter_map(|entry| {
            let name = entry.file_name().to_str()?.to_owned();
            let state = std::fs::metadata(entry.path().join(STATE_FILE)).ok()?;
            name.starts_with(PACK_PREFIX).then(|| (name, state.modified().ok()))
        })
        .collect();
    marks.sort();
    marks
}

/// titan.tf refuses a whole report over one version it can't read.
fn is_version(version: &str) -> bool {
    (1..=MAX_VERSION).contains(&version.len())
        && version.bytes().all(|b| b.is_ascii_alphanumeric() || b"_.+-".contains(&b))
}

/// The report: turned on packs of Titan's own, not the mods of others.
fn body(locals: &[(LocalPack, bool)]) -> Value {
    let packs: Vec<Value> = locals
        .iter()
        .filter(|(pack, disabled)| !disabled && mods::find(&pack.key).is_none() && is_version(&pack.version))
        .take(MAX_PACKS)
        .map(|(pack, _)| json!({ "key": pack.key, "version": pack.version }))
        .collect();
    json!({ "packs": packs })
}

/// The last report, or the last try.
struct Sent {
    session: Session,
    marks: Marks,
    at: Instant,
    /// False when it is worth another try soon.
    settled: bool,
}

impl Sent {
    fn is_due(&self, session: &Session, marks: &Marks, since: Duration) -> bool {
        self.session != *session || self.marks != *marks || since >= if self.settled { AGAIN } else { RETRY }
    }
}

/// Sends the report when there is something new to tell.
async fn report(state: &AppState, last: &mut Option<Sent>) {
    if !has_session_for_site(state).await {
        return;
    }
    let Some(session) = state.session.read().await.clone() else { return };
    // Without a TF2 folder (its drive is unplugged, say) the last report stays.
    let Ok(tf2) = state.tf2().await else { return };
    let custom = tf2.custom_dir.clone();
    let Ok(marks) = tokio::task::spawn_blocking(move || marks(&custom)).await else { return };
    if last.as_ref().is_some_and(|sent| !sent.is_due(&session, &marks, sent.at.elapsed())) {
        return;
    }
    let body = body(&local_packs(&tf2).await);
    let result = api::send(state, Method::PUT, PATH, Some(&body), &api::new_idempotency_key()).await;
    let settled = match &result {
        Ok(()) => {
            log::info!("pack versions sent to titan.tf: {}", body["packs"].as_array().map_or(0, Vec::len));
            true
        }
        Err(e) => {
            log::info!("pack versions not sent: {e}");
            !(e.is_unreachable() || e.is_retryable())
        }
    };
    *last = Some(Sent { session, marks, at: Instant::now(), settled });
}

/// Keeps titan.tf's copy current for as long as the launcher is open.
pub fn spawn_report(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let mut last = None;
        loop {
            tokio::time::sleep(TICK).await;
            report(&app.state::<AppState>(), &mut last).await;
        }
    });
}

#[cfg(test)]
mod tests;
