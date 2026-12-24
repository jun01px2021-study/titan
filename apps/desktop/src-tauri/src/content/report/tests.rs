//! What is sent, and when, against a local titan.tf and a TF2 folder on disk.

use std::sync::{Arc, Mutex};

use tokio::io::{AsyncReadExt, AsyncWriteExt};

use super::*;
use crate::settings::Settings;

fn pack(key: &str, version: &str) -> LocalPack {
    LocalPack {
        key: key.to_owned(),
        name: format!("{key} pack"),
        version: version.to_owned(),
        tree_hash: "b".repeat(64),
        installed_at: 0,
        files: Vec::new(),
    }
}

#[test]
fn only_turned_on_titan_packs_are_reported() {
    let someone_elses = pack("mysthud", "1");
    assert!(mods::find(&someone_elses.key).is_some());
    let locals = [
        (pack("core", "2026.12.20-1a2b3c4d"), false),
        (pack("mode-ff2", "1"), true),
        (pack("maps", "not a version"), false),
        (someone_elses, false),
    ];
    assert_eq!(body(&locals), json!({ "packs": [{ "key": "core", "version": "2026.12.20-1a2b3c4d" }] }));
    assert_eq!(body(&[]), json!({ "packs": [] }));
}

#[test]
fn versions_titan_would_refuse_are_known() {
    assert!(is_version("1.0+b_2-a"));
    assert!(is_version(&"1".repeat(MAX_VERSION)));
    for bad in ["", "1 0", "é", &"1".repeat(MAX_VERSION + 1)] {
        assert!(!is_version(bad), "{bad:?}");
    }
}

#[test]
fn a_report_is_repeated_only_when_it_has_to_be() {
    let session = |cookie: &str| Session { origin: "https://titan.tf".into(), cookie: cookie.into() };
    let marks = |name: &str| vec![(name.to_owned(), Some(SystemTime::UNIX_EPOCH))];
    let mut sent = Sent { session: session("a"), marks: marks("titan-core"), at: Instant::now(), settled: true };
    assert!(!sent.is_due(&session("a"), &marks("titan-core"), RETRY));
    assert!(sent.is_due(&session("a"), &marks("titan-core"), AGAIN), "once a day");
    assert!(sent.is_due(&session("b"), &marks("titan-core"), Duration::ZERO), "another account");
    assert!(sent.is_due(&session("a"), &marks("titan-maps"), Duration::ZERO), "other packs");
    sent.settled = false;
    assert!(sent.is_due(&session("a"), &marks("titan-core"), RETRY), "it did not arrive");
}

/// A local titan.tf that answers every request and keeps what it was sent.
async fn titan(status: &'static str) -> (String, Arc<Mutex<Vec<String>>>) {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.expect("bind");
    let url = format!("http://{}", listener.local_addr().expect("addr"));
    let requests: Arc<Mutex<Vec<String>>> = Arc::default();
    let seen = Arc::clone(&requests);
    tokio::spawn(async move {
        while let Ok((mut socket, _)) = listener.accept().await {
            let (mut request, mut buf) = (String::new(), [0u8; 4096]);
            // The body is the last thing sent and ends the JSON.
            while !request.ends_with('}') {
                match socket.read(&mut buf).await {
                    Ok(read) if read > 0 => request.push_str(&String::from_utf8_lossy(&buf[..read])),
                    _ => break,
                }
            }
            seen.lock().expect("lock").push(request);
            let answer = format!("HTTP/1.1 {status}\r\ncontent-length: 2\r\nconnection: close\r\n\r\n{{}}");
            let _ = socket.write_all(answer.as_bytes()).await;
        }
    });
    (url, requests)
}

/// A signed-out launcher with an empty TF2 folder.
fn launcher(dir: &Path, site: &str) -> AppState {
    std::fs::create_dir_all(dir.join("tf/custom")).expect("mkdir");
    std::fs::write(dir.join("tf/gameinfo.txt"), "\"GameInfo\"\n{\n}\n").expect("gameinfo");
    let settings = Settings {
        tf2_path: Some(dir.to_path_buf()),
        site_url: site.to_owned(),
        ..Settings::default()
    };
    AppState::new(settings, dir.join("settings.json")).expect("state")
}

async fn sign_in(state: &AppState) {
    let origin = state.settings().await.site_origin();
    *state.session.write().await = Some(Session { origin, cookie: "session=a".into() });
}

fn put(dir: &Path, pack: &LocalPack) {
    let folder = dir.join("tf/custom").join(format!("{PACK_PREFIX}{}", pack.key));
    std::fs::create_dir_all(&folder).expect("mkdir");
    std::fs::write(folder.join(STATE_FILE), serde_json::to_vec(pack).expect("json")).expect("write");
}

#[tokio::test]
async fn the_account_hears_of_every_change_once() {
    let dir = tempfile::tempdir().expect("tempdir");
    let (site, requests) = titan("200 OK").await;
    let state = launcher(dir.path(), &site);
    put(dir.path(), &pack("core", "1"));
    let mut last = None;
    report(&state, &mut last).await;
    assert!(requests.lock().expect("lock").is_empty(), "signed out");

    sign_in(&state).await;
    report(&state, &mut last).await;
    report(&state, &mut last).await;
    put(dir.path(), &pack("maps", "3"));
    report(&state, &mut last).await;

    let requests = requests.lock().expect("lock");
    assert_eq!(requests.len(), 2, "nothing is sent twice");
    assert!(requests[0].starts_with("PUT /api/core/launcher-packs "));
    assert!(requests[0].ends_with(r#"{"packs":[{"key":"core","version":"1"}]}"#));
    assert!(requests[1].contains(r#"{"key":"maps","version":"3"}"#));
}

#[tokio::test]
async fn a_report_that_fails_is_tried_again_later() {
    for (status, settled) in [("503 Service Unavailable", false), ("400 Bad Request", true)] {
        let dir = tempfile::tempdir().expect("tempdir");
        let (site, requests) = titan(status).await;
        let state = launcher(dir.path(), &site);
        sign_in(&state).await;
        let mut last = None;
        report(&state, &mut last).await;
        report(&state, &mut last).await;
        assert_eq!(requests.lock().expect("lock").len(), 1, "{status}: not at once");
        assert_eq!(last.map(|sent| sent.settled), Some(settled), "{status}");
    }
}
