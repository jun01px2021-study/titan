use super::*;

#[test]
fn backoff_grows_and_caps() {
    let d1 = backoff(1, 0).as_millis();
    let d2 = backoff(2, 0).as_millis();
    let d3 = backoff(3, 0).as_millis();
    assert!(d1 >= 500 && d2 >= 1000 && d3 >= 2000);
    assert!(backoff(20, 12345).as_millis() <= u128::from(MAX_BACKOFF_MS + MAX_BACKOFF_MS / 4));
    assert!(backoff(20, 0).as_millis() >= u128::from(MAX_BACKOFF_MS));
}

#[test]
fn hashes_files_and_part_paths() {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = dir.path().join("a.txt");
    std::fs::write(&path, "hello").expect("write");
    let (sha, size) = hash_file_blocking(&path).expect("hash");
    assert_eq!(sha, "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824");
    assert_eq!(size, 5);
    assert_eq!(part_path(&path), dir.path().join("a.txt.part"));
}

/// An endless reader that cancels `token` after `after` chunks, like a
/// press on Cancel all in the middle of hashing a huge file.
struct CancelMidway {
    token: CancellationToken,
    reads: usize,
    after: usize,
}

impl Read for CancelMidway {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        self.reads += 1;
        if self.reads == self.after {
            self.token.cancel();
        }
        buf.fill(7);
        Ok(buf.len())
    }
}

#[test]
fn hashing_stops_within_a_chunk_of_cancel() {
    let token = CancellationToken::new();
    let mut reader = CancelMidway { token: token.clone(), reads: 0, after: 3 };
    let result = hash_cancellable(&mut reader, &token).map(|(_, size)| size);
    assert!(matches!(result, Err(AppError::Cancelled)), "{result:?}");
    assert_eq!(reader.reads, 3, "no chunk is read after the cancel");
}

#[tokio::test]
async fn hash_file_ends_at_once_when_cancelled() {
    let dir = tempfile::tempdir().expect("tempdir");
    let path = dir.path().join("big.vpk");
    std::fs::write(&path, vec![1u8; 3 * HASH_BUFFER]).expect("write");
    let token = CancellationToken::new();
    let (sha, size) = hash_file(path.clone(), &token).await.expect("hash");
    assert_eq!((sha, size), hash_file_blocking(&path).expect("hash"));
    token.cancel();
    assert!(matches!(hash_file(path, &token).await, Err(AppError::Cancelled)));
}

#[test]
fn reads_the_data_centre_of_an_answer() {
    let served = |ray: &str| {
        let mut headers = HeaderMap::new();
        headers.insert("cf-ray", ray.parse().expect("header"));
        data_centre(&headers)
    };
    assert_eq!(served("8f2a1c0d3e4b5a69-SIN").as_deref(), Some("SIN"));
    for odd in ["8f2a1c0d3e4b5a69", "8f2a1c0d3e4b5a69-", "8f2a-sin", "8f2a-SING", "SIN"] {
        assert_eq!(served(odd), None, "{odd}");
    }
    assert_eq!(data_centre(&HeaderMap::new()), None);
}

#[derive(Clone, Copy)]
enum Mode {
    /// Honours `Range: bytes=N-` with 206; optionally 500s the first request.
    Normal { fail_first: bool },
    /// Always answers 200 with the whole body.
    IgnoreRange,
    /// Sends headers + the first `n` bytes, then stalls.
    Stall(usize),
    /// Every connection drops after `n` more bytes.
    Drops(usize),
}

struct Served {
    url: String,
    hits: std::sync::Arc<std::sync::atomic::AtomicUsize>,
    /// Lower-cased request heads, in order.
    requests: std::sync::Arc<std::sync::Mutex<Vec<String>>>,
}

impl Served {
    fn request(&self, i: usize) -> String {
        self.requests.lock().expect("lock")[i].clone()
    }
}

/// Minimal HTTP/1.1 test server.
async fn serve(body: &'static [u8], mode: Mode) -> Served {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let addr = listener.local_addr().expect("addr");
    let hits = std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let requests = std::sync::Arc::new(std::sync::Mutex::new(Vec::new()));
    let (counter, log) = (std::sync::Arc::clone(&hits), std::sync::Arc::clone(&requests));
    tokio::spawn(async move {
        loop {
            let Ok((mut socket, _)) = listener.accept().await else { return };
            let n = counter.fetch_add(1, Ordering::SeqCst);
            let mut buf = vec![0u8; 4096];
            let read = socket.read(&mut buf).await.unwrap_or(0);
            let request = String::from_utf8_lossy(&buf[..read]).to_ascii_lowercase();
            log.lock().expect("lock").push(request.clone());
            let start = request
                .lines()
                .find_map(|l| l.strip_prefix("range: bytes="))
                .and_then(|r| r.trim().trim_end_matches('-').parse::<usize>().ok())
                .unwrap_or(0);
            let head = |status: &str, len: usize| {
                format!("HTTP/1.1 {status}\r\ncontent-length: {len}\r\ncf-ray: 8f2a1c0d3e4b5a69-SIN\r\nconnection: close\r\n\r\n")
                    .into_bytes()
            };
            match mode {
                Mode::Normal { fail_first: true } if n == 0 => {
                    let _ = socket
                        .write_all(b"HTTP/1.1 500 Internal Server Error\r\ncontent-length: 0\r\nconnection: close\r\n\r\n")
                        .await;
                }
                Mode::Normal { .. } => {
                    let (status, part) = if start > 0 { ("206 Partial Content", &body[start..]) } else { ("200 OK", body) };
                    let mut out = head(status, part.len());
                    out.extend_from_slice(part);
                    let _ = socket.write_all(&out).await;
                }
                Mode::Drops(n) => {
                    let status = if start > 0 { "206 Partial Content" } else { "200 OK" };
                    let mut out = head(status, body.len() - start);
                    out.extend_from_slice(&body[start..body.len().min(start + n)]);
                    let _ = socket.write_all(&out).await;
                }
                Mode::IgnoreRange => {
                    let mut out = head("200 OK", body.len());
                    out.extend_from_slice(body);
                    let _ = socket.write_all(&out).await;
                }
                Mode::Stall(first) => {
                    let mut out = head("200 OK", body.len());
                    out.extend_from_slice(&body[..first]);
                    let _ = socket.write_all(&out).await;
                    let _ = socket.flush().await;
                    tokio::time::sleep(Duration::from_secs(60)).await;
                }
            }
            let _ = socket.shutdown().await;
        }
    });
    Served {
        url: format!("http://{addr}/file.bin"),
        hits,
        requests,
    }
}

fn manifest_file(url: String, body: &[u8]) -> ManifestFile {
    ManifestFile {
        path: "materials/file.bin".into(),
        size: body.len() as u64,
        sha256: hex::encode(Sha256::digest(body)),
        url,
    }
}

const BODY: &[u8] = b"0123456789abcdefghijklmnopqrstuvwxyz";

/// `dest` with an existing 10-byte `.part` from an earlier run.
fn partial_dest(dir: &Path) -> PathBuf {
    let dest = dir.join("materials/file.bin");
    std::fs::create_dir_all(dest.parent().expect("parent")).expect("mkdir");
    std::fs::write(part_path(&dest), &BODY[..10]).expect("write part");
    dest
}

#[tokio::test]
async fn downloads_with_retry_and_resume() {
    let server = serve(BODY, Mode::Normal { fail_first: true }).await;
    let dir = tempfile::tempdir().expect("tempdir");
    let dest = partial_dest(dir.path());
    let counters = Counters::default();
    let file = manifest_file(server.url.clone(), BODY);
    download_file(&reqwest::Client::new(), &file, &dest, &counters, &CancellationToken::new())
        .await
        .expect("download");
    assert_eq!(std::fs::read(&dest).expect("read"), BODY);
    assert!(!part_path(&dest).exists());
    assert_eq!(server.hits.load(Ordering::SeqCst), 2, "one 500, then one ranged request");
    // The retry really resumed: it asked for the remaining bytes only.
    assert!(server.request(1).contains("range: bytes=10-"), "{}", server.request(1));
    assert_eq!(counters.bytes.load(Ordering::Relaxed), BODY.len() as u64);
    assert_eq!(counters.fetched(), BODY.len() as u64 - 10, "speed excludes resumed bytes");
    assert_eq!(counters.files.load(Ordering::Relaxed), 1);
}

#[tokio::test]
async fn a_connection_that_keeps_dropping_gets_there() {
    let server = serve(BODY, Mode::Drops(5)).await;
    let dir = tempfile::tempdir().expect("tempdir");
    let dest = dir.path().join("materials/file.bin");
    let counters = Counters::default();
    let file = manifest_file(server.url.clone(), BODY);
    download_file(&reqwest::Client::new(), &file, &dest, &counters, &CancellationToken::new())
        .await
        .expect("download");
    assert_eq!(std::fs::read(&dest).expect("read"), BODY);
    assert_eq!(server.hits.load(Ordering::SeqCst), 8, "five new bytes each time");
    assert_eq!(counters.fetched(), BODY.len() as u64, "nothing was downloaded twice");
    assert!(counters.take_lost() && !counters.take_lost());
}

#[test]
fn a_wrong_answer_is_not_a_lost_connection() {
    let api = |status: u16| AppError::Api { status, code: "X".into(), message: String::new() };
    let mut patience = Patience::default();
    for _ in 1..MAX_ATTEMPTS {
        assert!(patience.again(&api(500), 10, 0).is_some());
    }
    assert!(patience.again(&api(500), 10, 0).is_none(), "the last of {MAX_ATTEMPTS} tries");
    assert!(patience.again(&api(500), 11, 0).is_some(), "a new byte starts the count again");
    assert!(patience.again(&api(404), 12, 0).is_none());

    let mut patience = Patience::default();
    for _ in 0..4 * MAX_ATTEMPTS {
        assert!(patience.again(&api(503), 10, 0).is_some(), "only the time counts");
    }
    patience.lost_since = Instant::now().checked_sub(LOST_LIMIT);
    assert!(patience.lost_since.is_none() || patience.again(&api(503), 10, 0).is_none());
}

#[tokio::test]
async fn restarts_when_the_server_ignores_ranges() {
    let server = serve(BODY, Mode::IgnoreRange).await;
    let dir = tempfile::tempdir().expect("tempdir");
    let dest = partial_dest(dir.path());
    let counters = Counters::default();
    let file = manifest_file(server.url.clone(), BODY);
    download_file(&reqwest::Client::new(), &file, &dest, &counters, &CancellationToken::new())
        .await
        .expect("download");
    assert_eq!(std::fs::read(&dest).expect("read"), BODY);
    assert!(server.request(0).contains("range: bytes=10-"));
    assert_eq!(counters.bytes.load(Ordering::Relaxed), BODY.len() as u64);
    assert_eq!(counters.fetched(), BODY.len() as u64);
}

#[tokio::test]
async fn rejects_checksum_mismatch_after_one_fresh_retry() {
    const SERVED: &[u8] = b"tampered content";
    let server = serve(SERVED, Mode::Normal { fail_first: false }).await;
    let dir = tempfile::tempdir().expect("tempdir");
    let dest = dir.path().join("x.bin");
    let mut file = manifest_file(server.url.clone(), SERVED);
    file.sha256 = "0".repeat(64);
    let counters = Counters::default();
    let result = download_file(&reqwest::Client::new(), &file, &dest, &counters, &CancellationToken::new()).await;
    assert!(matches!(result, Err(AppError::Checksum { .. })));
    assert!(!dest.exists());
    assert!(!part_path(&dest).exists());
    assert_eq!(server.hits.load(Ordering::SeqCst), MAX_CHECKSUM_ATTEMPTS as usize);
    assert!(!server.request(0).contains("cache-control"));
    assert!(server.request(1).contains("cache-control: no-cache"), "{}", server.request(1));
    assert_eq!(counters.bytes.load(Ordering::Relaxed), 0, "failed bytes are rolled back");
    assert_eq!(counters.fetched(), 2 * SERVED.len() as u64, "they were downloaded, so the speed keeps them");
}

#[tokio::test]
async fn cancellation_before_start() {
    let token = CancellationToken::new();
    token.cancel();
    let dir = tempfile::tempdir().expect("tempdir");
    let file = manifest_file("http://127.0.0.1:9/never".into(), b"abc");
    let result = download_file(&reqwest::Client::new(), &file, &dir.path().join("a"), &Counters::default(), &token).await;
    assert!(matches!(result, Err(AppError::Cancelled)));
}

#[tokio::test]
async fn cancellation_mid_stream_keeps_partial_data() {
    let server = serve(BODY, Mode::Stall(8)).await;
    let dir = tempfile::tempdir().expect("tempdir");
    let dest = dir.path().join("materials/file.bin");
    let file = manifest_file(server.url.clone(), BODY);
    let counters = std::sync::Arc::new(Counters::default());
    let token = CancellationToken::new();
    let task = {
        let (counters, token, dest) = (std::sync::Arc::clone(&counters), token.clone(), dest.clone());
        tokio::spawn(async move {
            download_file(&reqwest::Client::new(), &file, &dest, &counters, &token).await
        })
    };
    let deadline = std::time::Instant::now() + Duration::from_secs(10);
    while counters.bytes.load(Ordering::Relaxed) < 8 {
        assert!(std::time::Instant::now() < deadline, "first chunk never arrived");
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    token.cancel();
    let result = task.await.expect("join");
    assert!(matches!(result, Err(AppError::Cancelled)), "{result:?}");
    assert_eq!(std::fs::read(part_path(&dest)).expect("part kept"), &BODY[..8]);
    assert!(!dest.exists());
    assert_eq!(counters.bytes.load(Ordering::Relaxed), 8, "partial bytes stay counted");
}
