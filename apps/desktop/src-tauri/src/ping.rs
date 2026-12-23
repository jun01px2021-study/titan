//! Real ping to the Titan servers from the player's PC (#942): the time an
//! A2S_INFO query takes to get its first answer over UDP, the same query the
//! TF2 server browser times. Best of a few tries, so one lost packet or a busy
//! moment does not count.
//!
//! The UI asks about every 30 s while the window shows. The results also go to
//! the titan.tf page the launcher shows (`site_view`), which a browser cannot
//! time this way: `window.__titanLauncherPings`, then the
//! `titan:launcher-pings` event (`apps/web/src/lib/launcher-pings.ts`).

use std::net::SocketAddr;
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::Serialize;
use tauri::AppHandle;
use tokio::net::{lookup_host, UdpSocket};
use tokio::task::JoinSet;
use tokio::time::timeout;

use crate::error::{AppError, AppResult};
use crate::launcher::validate_address;
use crate::site_view::send_script;

/// A2S_INFO: four 0xFF, 'T', "Source Engine Query" and its NUL.
pub(crate) const A2S_INFO: &[u8] = b"\xFF\xFF\xFF\xFFTSource Engine Query\0";
/// The first answer to A2S_INFO: a challenge ('A') or the info itself ('I').
const ANSWERS: [u8; 2] = *b"AI";
const TF2_PORT: u16 = 27015;
const TRIES: usize = 3;
const WAIT: Duration = Duration::from_millis(1500);
/// More is not a server list but a scan.
pub const MAX_SERVERS: usize = 64;

/// One server's round trip; `ms` is None when no try was answered.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ServerPing {
    pub address: String,
    pub ms: Option<u32>,
}

/// The last results, sent again to each site page that loads.
static LAST: Mutex<Option<String>> = Mutex::new(None);

/// "host:port", "host" (TF2's port) or "[v6]:port" to a socket address.
pub async fn resolve(address: &str) -> Option<SocketAddr> {
    let target = if address.starts_with('[') || address.matches(':').count() == 1 {
        address.to_owned()
    } else {
        format!("{address}:{TF2_PORT}")
    };
    let found = timeout(WAIT, lookup_host(target)).await.ok()?.ok()?;
    let mut first = None;
    for addr in found {
        if addr.is_ipv4() {
            return Some(addr);
        }
        first.get_or_insert(addr);
    }
    first
}

/// Whether `reply` is a Source server's answer to A2S_INFO.
pub fn is_answer(reply: &[u8]) -> bool {
    reply.len() >= 5 && reply[..4] == [0xFF; 4] && ANSWERS.contains(&reply[4])
}

/// A fresh UDP socket that hears only `addr`.
pub(crate) async fn socket_to(addr: SocketAddr) -> Option<UdpSocket> {
    let local: SocketAddr = if addr.is_ipv4() { ([0, 0, 0, 0], 0).into() } else { (std::net::Ipv6Addr::UNSPECIFIED, 0).into() };
    let socket = UdpSocket::bind(local).await.ok()?;
    socket.connect(addr).await.ok()?;
    Some(socket)
}

/// One try: a fresh socket, so a late answer to an earlier try is never timed.
async fn one_try(addr: SocketAddr, wait: Duration) -> Option<Duration> {
    let socket = socket_to(addr).await?;
    let start = Instant::now();
    socket.send(A2S_INFO).await.ok()?;
    let mut buf = [0u8; 1400];
    let deadline = start + wait;
    loop {
        let left = deadline.checked_duration_since(Instant::now())?;
        let n = timeout(left, socket.recv(&mut buf)).await.ok()?.ok()?;
        if is_answer(&buf[..n]) {
            return Some(start.elapsed());
        }
    }
}

/// The best of [`TRIES`] tries in whole milliseconds (at least 1).
pub async fn ping(addr: SocketAddr, wait: Duration) -> Option<u32> {
    let mut best: Option<Duration> = None;
    for _ in 0..TRIES {
        if let Some(rtt) = one_try(addr, wait).await {
            best = Some(best.map_or(rtt, |b| b.min(rtt)));
        }
    }
    best.map(|d| u32::try_from(d.as_millis()).unwrap_or(u32::MAX).max(1))
}

async fn ping_address(address: String) -> ServerPing {
    let ms = match resolve(&address).await {
        Some(addr) => ping(addr, WAIT).await,
        None => None,
    };
    ServerPing { address, ms }
}

/// Checked, trimmed and without repeats, in the order given.
pub fn checked(addresses: &[String]) -> AppResult<Vec<String>> {
    if addresses.len() > MAX_SERVERS {
        return Err(AppError::invalid(format!("at most {MAX_SERVERS} servers at a time")));
    }
    let mut out: Vec<String> = Vec::with_capacity(addresses.len());
    for a in addresses {
        let a = validate_address(a)?;
        if !a.is_empty() && !out.iter().any(|seen| seen == a) {
            out.push(a.to_owned());
        }
    }
    Ok(out)
}

/// The script that hands `pings` to a site page.
pub fn page_script(pings: &[ServerPing], at_ms: u64) -> String {
    let servers: serde_json::Map<String, serde_json::Value> =
        pings.iter().map(|p| (p.address.clone(), p.ms.map_or(serde_json::Value::Null, Into::into))).collect();
    let data = serde_json::json!({ "at": at_ms, "servers": servers });
    format!("window.__titanLauncherPings = {data}; window.dispatchEvent(new Event(\"titan:launcher-pings\"));")
}

/// The last results for a site page that just loaded (`site_view`).
pub fn last_script() -> Option<String> {
    LAST.lock().ok().and_then(|l| l.clone())
}

/// Times each server at once and returns them in the order given.
pub async fn measure(addresses: Vec<String>) -> Vec<ServerPing> {
    let mut out: Vec<ServerPing> =
        addresses.iter().map(|address| ServerPing { address: address.clone(), ms: None }).collect();
    let mut tasks = JoinSet::new();
    for (i, address) in addresses.into_iter().enumerate() {
        tasks.spawn(async move { (i, ping_address(address).await) });
    }
    while let Some(done) = tasks.join_next().await {
        if let Ok((i, ping)) = done {
            out[i] = ping;
        }
    }
    out
}

/// Times the servers for the UI and the site's pages.
#[tauri::command]
pub async fn ping_servers(app: AppHandle, addresses: Vec<String>) -> AppResult<Vec<ServerPing>> {
    let pings = measure(checked(&addresses)?).await;
    let at = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |d| u64::try_from(d.as_millis()).unwrap_or(0));
    let script = page_script(&pings, at);
    send_script(&app, &script);
    if let Ok(mut last) = LAST.lock() {
        *last = Some(script);
    }
    Ok(pings)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A stand-in server that answers each query with `reply` after `delay`.
    async fn server(reply: &'static [u8], delay: Duration) -> SocketAddr {
        let socket = UdpSocket::bind("127.0.0.1:0").await.unwrap();
        let addr = socket.local_addr().unwrap();
        tokio::spawn(async move {
            let mut buf = [0u8; 64];
            while let Ok((n, from)) = socket.recv_from(&mut buf).await {
                assert_eq!(&buf[..n], A2S_INFO);
                tokio::time::sleep(delay).await;
                let _ = socket.send_to(reply, from).await;
            }
        });
        addr
    }

    #[tokio::test]
    async fn a_challenge_or_info_answer_is_timed() {
        let addr = server(b"\xFF\xFF\xFF\xFFA\x01\x02\x03\x04", Duration::from_millis(30)).await;
        let ms = ping(addr, Duration::from_millis(500)).await.expect("answered");
        assert!((30..500).contains(&ms), "{ms}");
        let addr = server(b"\xFF\xFF\xFF\xFFI\x11titan", Duration::ZERO).await;
        assert!(ping(addr, Duration::from_millis(500)).await.is_some());
    }

    #[tokio::test]
    async fn no_answer_or_a_wrong_one_is_none() {
        let silent = UdpSocket::bind("127.0.0.1:0").await.unwrap();
        let addr = silent.local_addr().unwrap();
        assert_eq!(ping(addr, Duration::from_millis(100)).await, None);
        let addr = server(b"HTTP/1.1 400", Duration::ZERO).await;
        assert_eq!(ping(addr, Duration::from_millis(100)).await, None);
    }

    #[test]
    fn answers_are_source_headers() {
        assert!(is_answer(b"\xFF\xFF\xFF\xFFA1234"));
        assert!(is_answer(b"\xFF\xFF\xFF\xFFI"));
        assert!(!is_answer(b"\xFF\xFF\xFF\xFFm"));
        assert!(!is_answer(b"\xFF\xFF\xFF"));
        assert!(!is_answer(b"\xFE\xFF\xFF\xFFI"));
    }

    #[tokio::test]
    async fn addresses_resolve_with_tf2_port_by_default() {
        assert_eq!(resolve("127.0.0.1").await, Some("127.0.0.1:27015".parse().unwrap()));
        assert_eq!(resolve("127.0.0.1:27016").await, Some("127.0.0.1:27016".parse().unwrap()));
        assert_eq!(resolve("[::1]:27015").await, Some("[::1]:27015".parse().unwrap()));
    }

    #[test]
    fn addresses_are_checked_and_deduplicated() {
        let list = |v: &[&str]| v.iter().map(|s| (*s).to_owned()).collect::<Vec<_>>();
        assert_eq!(
            checked(&list(&["1.2.3.4:27015", " 1.2.3.4:27015 ", "5.6.7.8"])).unwrap(),
            list(&["1.2.3.4:27015", "5.6.7.8"])
        );
        assert!(checked(&list(&["1.2.3.4;rm"])).is_err());
        assert!(checked(&vec!["1.2.3.4".to_owned(); MAX_SERVERS + 1]).is_err());
    }

    #[test]
    fn the_page_gets_json_it_can_read() {
        let pings = [
            ServerPing { address: "1.2.3.4:27015".into(), ms: Some(42) },
            ServerPing { address: "5.6.7.8:27015".into(), ms: None },
        ];
        let script = page_script(&pings, 7);
        assert_eq!(
            script,
            "window.__titanLauncherPings = {\"at\":7,\"servers\":{\"1.2.3.4:27015\":42,\"5.6.7.8:27015\":null}}; \
             window.dispatchEvent(new Event(\"titan:launcher-pings\"));"
        );
    }
}
