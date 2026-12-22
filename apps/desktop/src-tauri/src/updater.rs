//! In-app updates (tauri-plugin-updater), quiet by default.
//!
//! The app checks shortly after start and then every few hours. A new
//! version downloads in the background (minisign verified) and waits in
//! memory; the UI then shows a small "Restart to update" prompt. Restart
//! runs the installer with no window where that needs no elevation (see
//! `install_kind`) and opens the new version.
//!
//! The update endpoint and minisign public key are baked in at build time:
//! `TITAN_UPDATER_PUBKEY` (desktop.yml sets it to `plugins.updater.pubkey`
//! of `tauri.conf.json`) and optionally `TITAN_UPDATER_ENDPOINT`
//! (defaults to the endpoint in `tauri.conf.json`). Without a pubkey the
//! updater reports itself as not configured instead of failing.
//!
//! A portable launcher (#961) reads its own feed, `latest-portable.json`,
//! signed with the same key, and replaces its exe in place (`portable`).

pub mod install_kind;
pub mod portable;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, Runtime};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::error::{AppError, AppResult};
use crate::state::{describe_job, AppState};

pub use install_kind::configure;

/// Every change of [`UpdateStatus`], with the whole status as payload.
pub const EVENT_UPDATE_STATUS: &str = "updater://status";
/// First check after start: late enough not to compete with the first
/// screen's requests.
const FIRST_CHECK_DELAY: Duration = Duration::from_secs(20);
/// Background checks after the first one.
const CHECK_INTERVAL: Duration = Duration::from_secs(6 * 60 * 60);
/// Download progress events at most this often.
const PROGRESS_EVERY: Duration = Duration::from_millis(250);

/// Build-time values; CI exports unset repository variables as empty
/// strings, so empty means "not set".
fn non_empty(value: Option<&'static str>) -> Option<&'static str> {
    value.map(str::trim).filter(|v| !v.is_empty())
}

pub fn pubkey() -> Option<&'static str> {
    non_empty(option_env!("TITAN_UPDATER_PUBKEY"))
}

/// Endpoint override; `None` uses the one in `tauri.conf.json`.
fn endpoint() -> Option<&'static str> {
    non_empty(option_env!("TITAN_UPDATER_ENDPOINT"))
}

fn updater<R: Runtime>(app: &AppHandle<R>) -> AppResult<tauri_plugin_updater::Updater> {
    let key = pubkey().ok_or_else(|| AppError::Updater("This launcher can't update itself.".into()))?;
    let mut builder = app.updater_builder().pubkey(key);
    let endpoint = if crate::portable::is_portable() {
        Some(portable::endpoint())
    } else {
        endpoint()
    };
    if let Some(endpoint) = endpoint {
        let url = url::Url::parse(endpoint).map_err(|e| AppError::Updater(e.to_string()))?;
        builder = builder
            .endpoints(vec![url])
            .map_err(|e| AppError::Updater(e.to_string()))?;
    }
    builder.build().map_err(|e| AppError::Updater(e.to_string()))
}

/// Where the update flow is. Serialized flat into [`UpdateStatus`] with a
/// `phase` field (`idle`, `checking`, `upToDate`, `downloading`, `ready`,
/// `error`).
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(tag = "phase", rename_all = "camelCase", rename_all_fields = "camelCase")]
pub enum Phase {
    /// Not checked yet in this run.
    #[default]
    Idle,
    Checking,
    UpToDate,
    Downloading { version: String, downloaded: u64, total: Option<u64> },
    /// Downloaded and verified; a restart installs it.
    Ready { version: String, notes: Option<String> },
    /// The last check or download failed; the next check retries. The message
    /// is for people, what happened is in the log.
    Error { message: String },
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    pub configured: bool,
    pub current_version: String,
    #[serde(flatten)]
    pub phase: Phase,
}

/// A verified download waiting for the restart.
struct Ready {
    update: Update,
    bytes: Vec<u8>,
}

/// Updater state, managed by Tauri.
#[derive(Default)]
pub struct UpdaterSlot {
    phase: Mutex<Phase>,
    ready: Mutex<Option<Ready>>,
    /// A check or download is running.
    busy: AtomicBool,
    /// Steps already reported in this update attempt (#854).
    reported: Mutex<Vec<&'static str>>,
}

impl UpdaterSlot {
    fn phase(&self) -> Phase {
        self.phase.lock().map(|p| p.clone()).unwrap_or_default()
    }
}

fn status<R: Runtime>(app: &AppHandle<R>, phase: Phase) -> UpdateStatus {
    UpdateStatus {
        configured: pubkey().is_some(),
        current_version: app.package_info().version.to_string(),
        phase,
    }
}

fn set_phase<R: Runtime>(app: &AppHandle<R>, phase: Phase) {
    let slot = app.state::<UpdaterSlot>();
    if let Ok(mut current) = slot.phase.lock() {
        *current = phase.clone();
    }
    let _ = app.emit(EVENT_UPDATE_STATUS, status(app, phase));
}

/// Checks and, when a new version exists, downloads it. Returns the phase
/// it ended in. A finished download is never replaced: the restart
/// installs it and the next run checks again.
async fn check_and_download<R: Runtime>(app: &AppHandle<R>) -> Phase {
    if pubkey().is_none() {
        return Phase::Idle;
    }
    let slot = app.state::<UpdaterSlot>();
    if let ready @ Phase::Ready { .. } = slot.phase() {
        return ready;
    }
    if let Ok(mut reported) = slot.reported.lock() {
        reported.clear();
    }
    set_phase(app, Phase::Checking);
    let checked = match updater(app) {
        Ok(updater) => updater.check().await.map_err(|e| e.to_string()),
        Err(e) => Err(e.to_string()),
    };
    let update = match checked {
        Ok(Some(update)) => update,
        Ok(None) => {
            set_phase(app, Phase::UpToDate);
            return Phase::UpToDate;
        }
        Err(message) => return fail(app, "check", message),
    };
    let version = update.version.clone();
    log::info!("update {version} found; downloading in the background");
    set_phase(app, downloading(&version, 0, None));
    let mut downloaded = 0u64;
    let mut last = Instant::now();
    let progress = app.clone();
    let progress_version = version.clone();
    let result = update
        .download(
            move |chunk, total| {
                downloaded += chunk as u64;
                if last.elapsed() >= PROGRESS_EVERY {
                    last = Instant::now();
                    set_phase(&progress, downloading(&progress_version, downloaded, total));
                }
            },
            || {},
        )
        .await;
    match result {
        Ok(bytes) => {
            log::info!("update {version} downloaded and verified ({} bytes)", bytes.len());
            let notes = update.body.clone();
            if let Ok(mut ready) = slot.ready.lock() {
                *ready = Some(Ready { update, bytes });
            }
            let phase = Phase::Ready { version, notes };
            set_phase(app, phase.clone());
            phase
        }
        Err(e) => fail(app, download_step(&e), e.to_string()),
    }
}

fn downloading(version: &str, downloaded: u64, total: Option<u64>) -> Phase {
    Phase::Downloading { version: version.to_owned(), downloaded, total }
}

fn fail<R: Runtime>(app: &AppHandle<R>, step: &'static str, message: String) -> Phase {
    log::warn!("update {step} failed: {message}");
    let first = app
        .state::<UpdaterSlot>()
        .reported
        .lock()
        .map(|mut reported| should_report(&mut reported, step))
        .unwrap_or(false);
    if first {
        report_failure(app, step, &message);
    }
    let phase = Phase::Error { message: advice(step).into() };
    set_phase(app, phase.clone());
    phase
}

/// What the app says about a failed step.
fn advice(step: &str) -> &'static str {
    match step {
        "download" => "The update didn't finish downloading. Check your internet and try again.",
        "signature" => "The update arrived damaged. Try again.",
        "install" => "The update couldn't be installed. Restart the launcher and try again.",
        _ => "Couldn't check for updates. Check your internet and try again.",
    }
}

/// Steps whose failure is a client error (#854). A failed check is most
/// often just offline, so it only shows in the app and the log.
const REPORTED_STEPS: [&str; 3] = ["download", "signature", "install"];

/// True the first time `step` fails in this update attempt (reported steps only).
fn should_report(reported: &mut Vec<&'static str>, step: &'static str) -> bool {
    if !REPORTED_STEPS.contains(&step) || reported.contains(&step) {
        return false;
    }
    reported.push(step);
    true
}

/// Download errors from a bad or missing minisign signature.
fn download_step(error: &tauri_plugin_updater::Error) -> &'static str {
    use tauri_plugin_updater::Error;
    match error {
        Error::Minisign(_) | Error::Base64(_) | Error::SignatureUtf8(_) => "signature",
        _ => "download",
    }
}

/// The report for a failed step, in the UI crash reporter's shape
/// (`commands::client_error_body`): no user folder names, no URL queries.
fn failure_report(step: &str, message: &str) -> crate::commands::ClientErrorReport {
    crate::commands::ClientErrorReport {
        message: format!("update {step} failed: {}", scrub(message)),
        name: Some("UpdateError".into()),
        request_id: None,
        route: Some(format!("/updater/{step}")),
        stack: None,
    }
}

/// Sends one client error report in the background. Best effort: it never
/// blocks or fails the updater, and a failed send is only logged.
fn report_failure<R: Runtime>(app: &AppHandle<R>, step: &str, message: &str) {
    let version = app.package_info().version.to_string();
    let body = crate::commands::client_error_body(&failure_report(step, message), &version);
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let Some(state) = app.try_state::<AppState>() else {
            return;
        };
        if let Err(e) = crate::api::post_json(&state, "/core/client-errors", &body).await {
            log::warn!("update failure report failed: {e}");
        }
    });
}

/// Error text that is safe to send: the user folder name in paths becomes
/// `~`, URL query strings (signed links, tokens) are dropped, and the text
/// is cut to 300 characters.
fn scrub(message: &str) -> String {
    const USER_DIRS: [&str; 3] = ["\\users\\", "/users/", "/home/"];
    let lower = message.to_ascii_lowercase();
    let mut out = String::with_capacity(message.len());
    let mut i = 0;
    while i < message.len() {
        let rest = &lower[i..];
        if let Some(dir) = USER_DIRS.iter().find(|dir| rest.starts_with(**dir)) {
            let start = i + dir.len();
            let end = message[start..]
                .find(['\\', '/', '"', '\'', '\n'])
                .map_or(message.len(), |n| start + n);
            out.push_str(&message[i..start]);
            out.push('~');
            i = end;
            continue;
        }
        let in_url = message[..i].rsplit(char::is_whitespace).next().is_some_and(|w| w.contains("://"));
        if rest.starts_with('?') && in_url {
            i = message[i..]
                .find(|c: char| c.is_whitespace() || matches!(c, '"' | '\'' | ')'))
                .map_or(message.len(), |n| i + n);
            continue;
        }
        let c = message[i..].chars().next().unwrap_or_default();
        out.push(c);
        i += c.len_utf8();
    }
    out.chars().take(300).collect()
}

/// Starts a check in the background unless one is running.
fn start_check<R: Runtime>(app: &AppHandle<R>) {
    let slot = app.state::<UpdaterSlot>();
    if slot.busy.swap(true, Ordering::AcqRel) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        check_and_download(&app).await;
        app.state::<UpdaterSlot>().busy.store(false, Ordering::Release);
    });
}

/// The background loop: a first check after start, then one every
/// `CHECK_INTERVAL` and when titan.tf is back after an outage. Nothing runs in
/// builds without an update key.
pub fn spawn_background_checks<R: Runtime>(app: &AppHandle<R>) {
    if pubkey().is_none() {
        log::info!("updates are not configured for this build");
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(FIRST_CHECK_DELAY).await;
        let state = app.state::<AppState>();
        loop {
            start_check(&app);
            tokio::select! {
                () = tokio::time::sleep(CHECK_INTERVAL) => {}
                () = state.offline.back_online() => {}
            }
        }
    });
}

#[tauri::command]
pub fn update_status(app: AppHandle) -> UpdateStatus {
    let phase = app.state::<UpdaterSlot>().phase();
    status(&app, phase)
}

/// "Check for updates" in Settings: starts a check (and download) now. The
/// result arrives as `updater://status` events.
#[tauri::command]
pub fn check_for_update(app: AppHandle) -> UpdateStatus {
    start_check(&app);
    let phase = app.state::<UpdaterSlot>().phase();
    status(&app, phase)
}

/// Installs the downloaded update and restarts into the new version. On
/// Windows the plugin starts the installer and exits; the installer opens
/// the app again when it is done. Refused while content work is running,
/// so a restart never cuts a pack install or a backup in half.
#[tauri::command]
pub fn install_update(app: AppHandle, state: tauri::State<'_, AppState>) -> AppResult<()> {
    if let Some(job) = state.running_jobs().first() {
        return Err(AppError::Busy(describe_job(job)));
    }
    let slot = app.state::<UpdaterSlot>();
    let ready = slot
        .ready
        .lock()
        .map_err(|_| AppError::Updater("The update isn't ready yet. Try again.".into()))?
        .take()
        .ok_or_else(|| AppError::Updater("There is no update to install.".into()))?;
    log::info!("installing update {}", ready.update.version);
    let installed = if crate::portable::is_portable() {
        portable::install(&ready.bytes).map_err(|e| e.to_string())
    } else {
        ready.update.install(&ready.bytes).map_err(|e| e.to_string())
    };
    if let Err(message) = installed {
        fail(&app, "install", message);
        return Err(AppError::Updater(advice("install").into()));
    }
    app.restart()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn empty_build_values_are_unset() {
        assert_eq!(non_empty(Some("")), None);
        assert_eq!(non_empty(Some("  \n")), None);
        assert_eq!(non_empty(None), None);
        assert_eq!(non_empty(Some(" https://x/latest.json ")), Some("https://x/latest.json"));
    }

    fn json_of(phase: Phase) -> serde_json::Value {
        serde_json::to_value(UpdateStatus {
            configured: true,
            current_version: "0.1.0".into(),
            phase,
        })
        .unwrap()
    }

    #[test]
    fn status_is_flat_with_a_phase_tag() {
        assert_eq!(
            json_of(Phase::UpToDate),
            json!({ "configured": true, "currentVersion": "0.1.0", "phase": "upToDate" })
        );
        assert_eq!(
            json_of(downloading("0.1.1", 512, Some(2048))),
            json!({
                "configured": true,
                "currentVersion": "0.1.0",
                "phase": "downloading",
                "version": "0.1.1",
                "downloaded": 512,
                "total": 2048
            })
        );
        assert_eq!(
            json_of(Phase::Ready { version: "0.1.1".into(), notes: None }),
            json!({
                "configured": true,
                "currentVersion": "0.1.0",
                "phase": "ready",
                "version": "0.1.1",
                "notes": null
            })
        );
        assert_eq!(json_of(Phase::Error { message: "offline".into() })["message"], "offline");
    }

    #[test]
    fn each_reported_step_is_sent_once_per_attempt() {
        let mut reported = Vec::new();
        assert!(!should_report(&mut reported, "check"));
        assert!(should_report(&mut reported, "download"));
        assert!(!should_report(&mut reported, "download"));
        assert!(should_report(&mut reported, "signature"));
        assert!(should_report(&mut reported, "install"));
        reported.clear();
        assert!(should_report(&mut reported, "download"));
    }

    #[test]
    fn signature_errors_are_their_own_step() {
        let bad = tauri_plugin_updater::Error::SignatureUtf8("x".into());
        assert_eq!(download_step(&bad), "signature");
        let offline = tauri_plugin_updater::Error::Network("timed out".into());
        assert_eq!(download_step(&offline), "download");
    }

    #[test]
    fn failure_report_hides_user_folders_and_url_queries() {
        let report = failure_report(
            "install",
            "failed to run C:\\Users\\Jane Doe\\AppData\\setup.exe from https://cdn.example/a.exe?token=abc (os error 5); /home/jane/x",
        );
        let body = crate::commands::client_error_body(&report, "0.2.23");
        let message = body["message"].as_str().unwrap();
        assert!(message.starts_with("update install failed: failed to run C:\\Users\\~\\AppData"), "{message}");
        assert!(!message.to_lowercase().contains("jane"), "{message}");
        assert!(!message.contains("token"), "{message}");
        assert!(message.contains("https://cdn.example/a.exe (os error 5); /home/~/x"), "{message}");
        assert_eq!(body["app"], "desktop");
        assert_eq!(body["version"], "0.2.23");
        assert_eq!(body["name"], "UpdateError");
        assert_eq!(body["route"], "/updater/install");
        assert_eq!(scrub(&"é".repeat(400)).chars().count(), 300);
    }

    #[test]
    fn slot_starts_idle() {
        assert_eq!(UpdaterSlot::default().phase(), Phase::Idle);
    }
}
