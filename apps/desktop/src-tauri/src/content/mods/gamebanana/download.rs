//! Downloads a mod's file from GameBanana, with resume and retries. The file
//! counts only when its size and MD5 are the ones GameBanana lists.

use std::io::Read;
use std::path::Path;
use std::time::Instant;

use futures_util::StreamExt;
use md5::{Digest, Md5};
use reqwest::header::RANGE;
use reqwest::StatusCode;
use tokio::io::AsyncWriteExt;
use tokio_util::sync::CancellationToken;
use url::Url;

use super::api::{changed, down};
use super::parse::ModFile;
use crate::content::download::{size_of, Patience, MAX_CHECKSUM_ATTEMPTS};
use crate::content::TICK;
use crate::error::{AppError, AppResult};
use crate::fsutil;

const SITE: &str = "gamebanana.com";

/// Bytes done and bytes per second.
pub type Progress<'a> = &'a (dyn Fn(u64, u64) + Send + Sync);

fn md5_blocking(path: &Path) -> std::io::Result<(String, u64)> {
    let mut file = std::fs::File::open(path)?;
    let mut hash = Md5::new();
    let mut buffer = vec![0u8; 1 << 20];
    let mut size = 0u64;
    loop {
        let n = file.read(&mut buffer)?;
        if n == 0 {
            return Ok((hex::encode(hash.finalize()), size));
        }
        hash.update(&buffer[..n]);
        size += n as u64;
    }
}

/// Whether `path` holds exactly `file`.
pub async fn is_file(path: &Path, file: &ModFile) -> bool {
    let path = path.to_path_buf();
    let found = crate::low_priority::spawn(move || md5_blocking(&path)).await;
    matches!(found, Ok(Ok((md5, size))) if md5 == file.md5 && size == file.size)
}

/// Downloads end at GameBanana's own servers, wherever its link leads.
pub fn is_gamebanana(url: &Url) -> bool {
    let host = url.host_str().unwrap_or_default();
    let own = host == SITE || host.strip_suffix(SITE).is_some_and(|sub| sub.ends_with('.'));
    (own && url.scheme() == "https") || (cfg!(test) && host == "127.0.0.1")
}

/// Puts `file` from `url` at `dest`; what is there of `dest.part` is kept.
pub async fn fetch(
    client: &reqwest::Client,
    url: &str,
    file: &ModFile,
    dest: &Path,
    progress: Progress<'_>,
    cancel: &CancellationToken,
) -> AppResult<()> {
    let mut patience = Patience::default();
    let mut mismatches = 0;
    loop {
        let error = match attempt_once(client, url, file, dest, progress, cancel).await {
            Ok(()) => return Ok(()),
            Err(e) => e,
        };
        if cancel.is_cancelled() {
            return Err(AppError::Cancelled);
        }
        if matches!(error, AppError::Checksum { .. }) {
            mismatches += 1;
        }
        let have = size_of(&dest.with_extension("part")).await;
        let delay = patience.again(&error, have, file.size).filter(|_| mismatches < MAX_CHECKSUM_ATTEMPTS);
        let Some(delay) = delay else {
            // "GameBanana can't be reached", not the name of one of its servers.
            return Err(if matches!(error, AppError::Http(_)) { down(error) } else { error });
        };
        log::warn!("gamebanana: file {}: {error}; again in {delay:?}", file.id);
        tokio::select! {
            () = tokio::time::sleep(delay) => {}
            () = cancel.cancelled() => return Err(AppError::Cancelled),
        }
    }
}

async fn attempt_once(
    client: &reqwest::Client,
    url: &str,
    file: &ModFile,
    dest: &Path,
    progress: Progress<'_>,
    cancel: &CancellationToken,
) -> AppResult<()> {
    let part = dest.with_extension("part");
    let wrong = || AppError::Checksum { path: file.name.clone() };
    let mut have = match tokio::fs::metadata(&part).await {
        Ok(meta) if meta.len() <= file.size => meta.len(),
        Ok(_) => {
            tokio::fs::remove_file(&part).await?;
            0
        }
        Err(_) => 0,
    };
    if have < file.size {
        let mut request = client.get(url);
        if have > 0 {
            request = request.header(RANGE, format!("bytes={have}-"));
        }
        let response = tokio::select! {
            r = request.send() => r?,
            () = cancel.cancelled() => return Err(AppError::Cancelled),
        };
        if !is_gamebanana(response.url()) {
            return Err(changed(format!("file {} is served by {:?}", file.id, response.url().host_str())));
        }
        let status = response.status();
        if status == StatusCode::RANGE_NOT_SATISFIABLE {
            tokio::fs::remove_file(&part).await?;
            return Err(wrong());
        }
        if status.is_server_error() || status == StatusCode::TOO_MANY_REQUESTS {
            return Err(down(status));
        }
        if !status.is_success() {
            return Err(AppError::NotFound(format!("{} on GameBanana", file.name)));
        }
        let resumed = have > 0 && status == StatusCode::PARTIAL_CONTENT;
        if !resumed {
            have = 0;
        }
        let mut out = tokio::fs::OpenOptions::new()
            .create(true)
            .write(true)
            .append(resumed)
            .truncate(!resumed)
            .open(&part)
            .await?;
        let mut stream = response.bytes_stream();
        let (start, first) = (Instant::now(), have);
        let mut last = Instant::now();
        progress(have, 0);
        loop {
            let chunk = tokio::select! {
                c = stream.next() => c,
                () = cancel.cancelled() => {
                    out.flush().await?;
                    return Err(AppError::Cancelled);
                }
            };
            let Some(chunk) = chunk else { break };
            let chunk = match chunk {
                Ok(chunk) => chunk,
                Err(e) => {
                    // What arrived is kept for the next try.
                    out.flush().await?;
                    return Err(e.into());
                }
            };
            have += chunk.len() as u64;
            if have > file.size {
                drop(out);
                tokio::fs::remove_file(&part).await?;
                return Err(wrong());
            }
            out.write_all(&chunk).await?;
            if last.elapsed() >= TICK || have == file.size {
                last = Instant::now();
                let speed = (have - first) as f64 / start.elapsed().as_secs_f64().max(0.001);
                progress(have, speed as u64);
            }
        }
        out.flush().await?;
        if have < file.size {
            return Err(AppError::Io(std::io::ErrorKind::UnexpectedEof.into()));
        }
    }
    if !is_file(&part, file).await {
        tokio::fs::remove_file(&part).await?;
        return Err(wrong());
    }
    fsutil::rename_retry_async(&part, dest).await
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::sync::{Arc, Mutex};

    use tokio::io::AsyncReadExt;

    use super::*;

    const BODY: &[u8] = b"0123456789abcdefghijklmnopqrstuvwxyz";

    fn file() -> ModFile {
        ModFile {
            id: 7,
            name: "mod.zip".into(),
            size: BODY.len() as u64,
            added: 0,
            downloads: 0,
            md5: hex::encode(Md5::digest(BODY)),
            clean: true,
        }
    }

    /// Answers each request with the next of `answers`: (status line, body).
    async fn serve(answers: Vec<(&'static str, Vec<u8>)>) -> (String, Arc<Mutex<Vec<String>>>) {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.expect("bind");
        let url = format!("http://{}/dl/7", listener.local_addr().expect("addr"));
        let asked = Arc::new(Mutex::new(Vec::new()));
        let log = Arc::clone(&asked);
        tokio::spawn(async move {
            for (status, body) in answers {
                let Ok((mut socket, _)) = listener.accept().await else { return };
                let mut buf = vec![0u8; 4096];
                let n = socket.read(&mut buf).await.unwrap_or(0);
                log.lock().expect("lock").push(String::from_utf8_lossy(&buf[..n]).to_lowercase());
                let head = format!("HTTP/1.1 {status}\r\ncontent-length: {}\r\nconnection: close\r\n\r\n", body.len());
                let _ = socket.write_all(head.as_bytes()).await;
                let _ = socket.write_all(&body).await;
                let _ = socket.shutdown().await;
            }
        });
        (url, asked)
    }

    async fn run(url: &str, dest: &Path) -> (AppResult<()>, u64) {
        let seen = AtomicU64::new(0);
        let progress = |done: u64, _: u64| seen.store(done, Ordering::Relaxed);
        let client = reqwest::Client::new();
        let result = fetch(&client, url, &file(), dest, &progress, &CancellationToken::new()).await;
        (result, seen.load(Ordering::Relaxed))
    }

    #[tokio::test]
    async fn a_broken_download_goes_on_where_it_stopped() {
        let dir = tempfile::tempdir().expect("tempdir");
        let dest = dir.path().join("7.archive");
        std::fs::write(dir.path().join("7.part"), &BODY[..10]).expect("part");
        let (url, asked) = serve(vec![
            ("500 Internal Server Error", Vec::new()),
            ("206 Partial Content", BODY[10..].to_vec()),
        ])
        .await;
        let (result, seen) = run(&url, &dest).await;
        result.expect("download");
        assert_eq!(std::fs::read(&dest).expect("read"), BODY);
        assert_eq!(seen, BODY.len() as u64);
        assert!(asked.lock().expect("lock")[1].contains("range: bytes=10-"));
        assert!(!dir.path().join("7.part").exists());
        assert!(is_file(&dest, &file()).await);
    }

    #[tokio::test]
    async fn other_bytes_than_listed_are_refused_after_one_more_try() {
        let dir = tempfile::tempdir().expect("tempdir");
        let dest = dir.path().join("7.archive");
        let other = vec![b'x'; BODY.len()];
        let (url, asked) = serve(vec![("200 OK", other.clone()), ("200 OK", other)]).await;
        let (result, _) = run(&url, &dest).await;
        assert!(matches!(result, Err(AppError::Checksum { .. })), "{result:?}");
        assert_eq!(asked.lock().expect("lock").len(), 2);
        assert!(!dest.exists() && !dir.path().join("7.part").exists());
    }

    #[tokio::test]
    async fn a_file_that_is_gone_or_too_long_is_an_error() {
        let dir = tempfile::tempdir().expect("tempdir");
        let dest = dir.path().join("7.archive");
        let (url, asked) = serve(vec![("404 Not Found", Vec::new())]).await;
        let (result, _) = run(&url, &dest).await;
        assert!(matches!(result, Err(AppError::NotFound(_))), "{result:?}");
        assert_eq!(asked.lock().expect("lock").len(), 1);

        let long = [BODY, BODY].concat();
        let (url, _) = serve(vec![("200 OK", long.clone()), ("200 OK", long)]).await;
        let (result, _) = run(&url, &dest).await;
        assert!(matches!(result, Err(AppError::Checksum { .. })), "{result:?}");
    }

    #[test]
    fn only_gamebananas_own_servers_count() {
        for (url, own) in [
            ("https://files.gamebanana.com/mods/a.zip", true),
            ("https://gamebanana.com/dl/7", true),
            ("http://files.gamebanana.com/mods/a.zip", false),
            ("https://evilgamebanana.com/a.zip", false),
            ("https://gamebanana.com.evil.example/a.zip", false),
        ] {
            assert_eq!(is_gamebanana(&Url::parse(url).expect("url")), own, "{url}");
        }
    }
}
