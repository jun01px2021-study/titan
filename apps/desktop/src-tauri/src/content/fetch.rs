//! Downloads a pack's pending files into a staging folder, with progress
//! events and the download speed (TF2 packs and Pictures packs alike).

use std::path::Path;
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Instant;

use tauri::{AppHandle, Manager, Runtime};
use tokio_util::sync::CancellationToken;

use super::download::Counters;
use super::manifest::ManifestFile;
use super::speed::Meter;
use super::{emit, lanes, Phase, ProgressEvent, TICK};
use crate::error::AppResult;
use crate::state::AppState;
use crate::steam::running::tf2_running;

/// Fetches `pending` into `staging` (large and small files in their own
/// lanes) while a ticker reports bytes, files and speed every `TICK`.
pub async fn download_pending<R: Runtime>(
    app: &AppHandle<R>,
    state: &AppState,
    key: &str,
    pending: &[ManifestFile],
    staging: &Path,
    cancel: &CancellationToken,
) -> AppResult<()> {
    let bytes_total: u64 = pending.iter().map(|f| f.size).fold(0, u64::saturating_add);
    let files_total = pending.len() as u64;
    let counters = Arc::new(Counters::default());
    let ticker_stop = CancellationToken::new();
    let ticker = {
        let app = app.clone();
        let key = key.to_owned();
        let counters = Arc::clone(&counters);
        let stop = ticker_stop.clone();
        tauri::async_runtime::spawn(async move {
            let mut meter = Meter::new(tf2_running);
            loop {
                // The page says that the connection is gone, and Play stops
                // waiting for this pack, as soon as titan.tf doesn't answer either.
                if counters.take_lost() {
                    if let Some(state) = app.try_state::<AppState>().filter(|state| state.offline.is_online()) {
                        state.offline.suspect();
                    }
                }
                // What this run downloaded (resumed `.part` bytes excluded).
                let bytes_per_sec = meter.sample(Instant::now(), counters.fetched());
                emit(
                    &app,
                    ProgressEvent {
                        bytes_done: counters.bytes.load(Ordering::Relaxed),
                        bytes_total,
                        files_done: counters.files.load(Ordering::Relaxed),
                        files_total,
                        bytes_per_sec,
                        served_from: counters.served_from(),
                        ..ProgressEvent::new(&key, Phase::Downloading)
                    },
                );
                tokio::select! {
                    () = tokio::time::sleep(TICK) => {}
                    () = stop.cancelled() => break,
                }
            }
        })
    };
    let concurrency = usize::from(state.settings.read().await.concurrency.max(1));
    let client = state.download_http.clone();
    let (small, large) = lanes::split_by_size(pending);
    let result = tokio::try_join!(
        lanes::fetch_files(&client, large, concurrency, staging, &counters, cancel),
        lanes::fetch_files(&client, small, lanes::SMALL_CONCURRENCY.max(concurrency), staging, &counters, cancel),
    )
    .map(|_| ());
    ticker_stop.cancel();
    let _ = ticker.await;
    result
}
