//! The upload speed test of the Downloads page (#1928). The launcher uploads
//! nothing big by itself, so there is no speed to read off: the player starts
//! a small test, which sends random bytes to titan.tf, where they are counted
//! and dropped. It never starts by itself, and not while TF2 runs.

use std::time::{Duration, Instant};

use futures_util::future::try_join_all;
use reqwest::Client;
use tauri::State;

use crate::content::speed::per_second;
use crate::error::{AppError, AppResult};
use crate::state::{AppState, JOB_UPLOAD_TEST};
use crate::steam::running::{check_closed, tf2_running, Running};
use crate::{api, auth};

/// Bytes in one request: the most the API takes.
const PIECE: usize = 256 * 1024;
/// Sent at the same time: 4 MiB.
const PIECES: usize = 16;
/// Sent on a slow connection, so the test still ends: 1 MiB.
const FEW_PIECES: usize = 4;
/// A first piece that took this long means a slow connection.
const SLOW: Duration = Duration::from_secs(1);
/// How often the test looks whether TF2 was started.
const LOOK: Duration = Duration::from_secs(1);

/// Sends a few megabytes to titan.tf and answers with bytes per second.
/// `GAME_RUNNING` when TF2 runs, also when it starts during the test.
#[tauri::command]
pub async fn test_upload_speed(state: State<'_, AppState>) -> AppResult<u64> {
    let url = state.settings.read().await.api_url("/content/upload-test");
    let _guard = state.begin_job(JOB_UPLOAD_TEST)?;
    let speed = measure(&state.http, &url, tf2_running).await?;
    log::info!("upload test: {speed} bytes per second");
    Ok(speed)
}

async fn measure(client: &Client, url: &str, running: Running) -> AppResult<u64> {
    check_closed(running)?;
    // Dropping the uploads stops them.
    tokio::select! {
        speed = upload(client, url) => speed,
        () = tf2_started(running) => Err(AppError::GameRunning),
    }
}

async fn tf2_started(running: Running) {
    while running() != Some(true) {
        tokio::time::sleep(LOOK).await;
    }
}

async fn upload(client: &Client, url: &str) -> AppResult<u64> {
    // Random, so nothing on the way can make it smaller.
    let mut piece = vec![0u8; PIECE];
    getrandom::fill(&mut piece).map_err(|e| AppError::invalid(format!("no randomness: {e}")))?;
    // Opens the connection, which is not part of the speed.
    let start = Instant::now();
    send(client, url, piece.clone()).await?;
    let count = pieces_after(start.elapsed());
    let start = Instant::now();
    try_join_all((0..count).map(|_| send(client, url, piece.clone()))).await?;
    Ok(per_second((count * PIECE) as u64, start.elapsed()))
}

fn pieces_after(first: Duration) -> usize {
    if first >= SLOW {
        FEW_PIECES
    } else {
        PIECES
    }
}

/// Without the session: the test doesn't need to know who runs it.
async fn send(client: &Client, url: &str, piece: Vec<u8>) -> AppResult<()> {
    let response = client
        .post(url)
        .timeout(api::WRITE_TIMEOUT)
        .header("origin", auth::DEEP_LINK_ORIGIN)
        .header(api::REQUEST_ID_HEADER, api::new_request_id())
        .body(piece)
        .send()
        .await?;
    match api::check(response).await {
        Ok(_) => Ok(()),
        Err(AppError::Api { status: 404, .. }) => {
            Err(AppError::NotFound("titan.tf can't test uploads yet. Try again later.".into()))
        }
        Err(AppError::Api { status: 429, .. }) => Err(AppError::invalid(
            "You tested a few times in a row. Try again in ten minutes.",
        )),
        Err(e) => Err(e),
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
    use std::sync::Arc;

    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;

    use super::*;

    struct Site {
        url: String,
        /// Bytes of the bodies that arrived whole.
        received: Arc<AtomicUsize>,
        requests: Arc<AtomicUsize>,
    }

    /// Reads every upload, then answers with `status`. `None`: never answers.
    async fn site(status: Option<&'static str>) -> Site {
        let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
        let url = format!("http://{}/upload-test", listener.local_addr().expect("addr"));
        let (received, requests) = (Arc::new(AtomicUsize::new(0)), Arc::new(AtomicUsize::new(0)));
        let (bytes, count) = (Arc::clone(&received), Arc::clone(&requests));
        tokio::spawn(async move {
            loop {
                let Ok((mut socket, _)) = listener.accept().await else { return };
                count.fetch_add(1, Ordering::SeqCst);
                let bytes = Arc::clone(&bytes);
                tokio::spawn(async move {
                    let mut request = Vec::new();
                    let mut chunk = vec![0u8; 64 * 1024];
                    loop {
                        let head = request.windows(4).position(|w| w == b"\r\n\r\n").map(|at| at + 4);
                        if head.is_some_and(|head| request.len() - head >= PIECE) {
                            break;
                        }
                        match socket.read(&mut chunk).await {
                            Ok(n) if n > 0 => request.extend_from_slice(&chunk[..n]),
                            _ => return,
                        }
                    }
                    bytes.fetch_add(PIECE, Ordering::SeqCst);
                    let Some(status) = status else {
                        tokio::time::sleep(Duration::from_secs(60)).await;
                        return;
                    };
                    let answer = format!("HTTP/1.1 {status}\r\ncontent-length: 0\r\nconnection: close\r\n\r\n");
                    let _ = socket.write_all(answer.as_bytes()).await;
                    let _ = socket.shutdown().await;
                });
            }
        });
        Site { url, received, requests }
    }

    fn closed() -> Option<bool> {
        Some(false)
    }

    #[tokio::test]
    async fn sends_the_first_piece_and_the_test() {
        let site = site(Some("200 OK")).await;
        let speed = measure(&Client::new(), &site.url, closed).await.expect("speed");
        assert!(speed > 0);
        let sent = site.received.load(Ordering::SeqCst);
        // A busy test machine may count as a slow connection.
        assert!(sent == (1 + PIECES) * PIECE || sent == (1 + FEW_PIECES) * PIECE, "{sent}");
    }

    #[tokio::test]
    async fn sends_nothing_while_tf2_runs() {
        let site = site(Some("200 OK")).await;
        let result = measure(&Client::new(), &site.url, || Some(true)).await;
        assert!(matches!(result, Err(AppError::GameRunning)), "{result:?}");
        assert_eq!(site.requests.load(Ordering::SeqCst), 0);
    }

    #[tokio::test]
    async fn stops_when_tf2_starts() {
        static PLAYING: AtomicBool = AtomicBool::new(false);
        let site = site(None).await;
        tokio::spawn(async {
            tokio::time::sleep(Duration::from_millis(200)).await;
            PLAYING.store(true, Ordering::SeqCst);
        });
        let start = Instant::now();
        let result = measure(&Client::new(), &site.url, || Some(PLAYING.load(Ordering::SeqCst))).await;
        assert!(matches!(result, Err(AppError::GameRunning)), "{result:?}");
        assert!(start.elapsed() < Duration::from_secs(10));
    }

    #[tokio::test]
    async fn an_older_site_gets_a_plain_answer() {
        let site = site(Some("404 Not Found")).await;
        let error = measure(&Client::new(), &site.url, closed).await.expect_err("no such route");
        assert_eq!(error.friendly(), "titan.tf can't test uploads yet. Try again later.");
        assert_eq!(site.requests.load(Ordering::SeqCst), 1);
    }

    #[tokio::test]
    async fn too_many_tests_get_a_plain_answer() {
        let site = site(Some("429 Too Many Requests")).await;
        let error = measure(&Client::new(), &site.url, closed).await.expect_err("too many");
        assert_eq!(error.friendly(), "You tested a few times in a row. Try again in ten minutes.");
    }

    #[test]
    fn a_slow_connection_sends_less() {
        assert_eq!(pieces_after(Duration::from_millis(80)), PIECES);
        assert_eq!(pieces_after(SLOW), FEW_PIECES);
    }
}
