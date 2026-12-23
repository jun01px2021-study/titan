//! Where this player's TF2 is (#1319), for the account card: on a server
//! (titan.tf's or any other), in the menus, or not known. titan.tf says which
//! server, from its own game session or from what Steam tells about the player;
//! the name and map come from the server itself, asked the way TF2's server
//! browser asks. Nothing here reads the game or its memory.

use std::net::SocketAddr;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::State;
use tokio::time::timeout;

use crate::api;
use crate::error::AppResult;
use crate::ping::{socket_to, A2S_INFO};
use crate::state::AppState;

const WAIT: Duration = Duration::from_millis(1200);
/// One lost packet must not take the name off the card.
const TRIES: usize = 2;
/// Server names are free text; the card has one line.
const MAX_TEXT: usize = 120;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Place {
    /// TF2 is open and on no server.
    Menu,
    Server,
    #[serde(other)]
    Unknown,
}

/// `GET /api/core/me/game`.
#[derive(Debug, Deserialize)]
pub struct MyGame {
    pub address: Option<String>,
    /// The name of one of titan.tf's servers.
    server: Option<String>,
    pub state: Place,
}

/// Where titan.tf sees the signed-in player's TF2.
pub async fn my_game(state: &AppState) -> AppResult<MyGame> {
    api::get_json(state, "/core/me/game").await
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CurrentGame {
    pub address: Option<String>,
    pub map: Option<String>,
    pub name: Option<String>,
    pub state: Place,
}

/// What a server says about itself.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct ServerInfo {
    pub map: Option<String>,
    pub name: Option<String>,
}

/// One line without control characters; None when nothing is left.
fn clean(text: &[u8]) -> Option<String> {
    let text: String = String::from_utf8_lossy(text).chars().map(|c| if c.is_control() { ' ' } else { c }).collect();
    let line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    (!line.is_empty()).then(|| line.chars().take(MAX_TEXT).collect())
}

/// "workshop/koth_example.ugc123" is koth_example to a player.
fn map_name(map: &str) -> &str {
    let map = map.strip_prefix("workshop/").unwrap_or(map);
    map.split_once(".ugc").map_or(map, |(name, _)| name)
}

/// The A2S_INFO answer after its header: a protocol byte, then the name and
/// the map, each ended by a NUL.
fn parse_info(body: &[u8]) -> Option<ServerInfo> {
    let mut texts = body.get(1..)?.split(|byte| *byte == 0);
    let name = clean(texts.next()?);
    let map = clean(texts.next()?).map(|map| map_name(&map).to_owned());
    Some(ServerInfo { map, name })
}

/// One question. A server first answers with a number to send back, so that
/// nobody can ask in another PC's name.
async fn ask(addr: SocketAddr, wait: Duration) -> Option<ServerInfo> {
    let socket = socket_to(addr).await?;
    socket.send(A2S_INFO).await.ok()?;
    let deadline = Instant::now() + wait;
    let mut answered = false;
    let mut buf = [0u8; 1400];
    loop {
        let left = deadline.checked_duration_since(Instant::now())?;
        let n = timeout(left, socket.recv(&mut buf)).await.ok()?.ok()?;
        match &buf[..n] {
            [0xFF, 0xFF, 0xFF, 0xFF, b'I', body @ ..] => return parse_info(body),
            [0xFF, 0xFF, 0xFF, 0xFF, b'A', number @ ..] if !answered && number.len() == 4 => {
                answered = true;
                socket.send(&[A2S_INFO, number].concat()).await.ok()?;
            }
            _ => {}
        }
    }
}

/// The name and map of the server at `addr`; None when it doesn't answer.
pub async fn server_info(addr: SocketAddr, wait: Duration) -> Option<ServerInfo> {
    for _ in 0..TRIES {
        if let Some(info) = ask(addr, wait).await {
            return Some(info);
        }
    }
    None
}

/// Asked every few seconds while TF2 runs and the launcher is in front.
#[tauri::command]
pub async fn current_game(state: State<'_, AppState>) -> AppResult<CurrentGame> {
    let game = my_game(&state).await?;
    // Only an address in numbers: nothing is looked up.
    let addr = game.address.as_deref().and_then(|address| address.parse().ok());
    let info = match addr {
        Some(addr) => server_info(addr, WAIT).await.unwrap_or_default(),
        None => ServerInfo::default(),
    };
    Ok(CurrentGame { address: game.address, map: info.map, name: game.server.or(info.name), state: game.state })
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::net::UdpSocket;

    const CHALLENGE: &[u8] = b"\xFF\xFF\xFF\xFFA\x01\x02\x03\x04";
    const INFO: &[u8] = b"\xFF\xFF\xFF\xFFI\x11Dust  Bowl\t24/7\0workshop/cp_example.ugc42\0tf\0Team Fortress\0";

    /// A stand-in server that wants its number back, and drops `lost` first.
    async fn server(lost: usize) -> SocketAddr {
        let socket = UdpSocket::bind("127.0.0.1:0").await.unwrap();
        let addr = socket.local_addr().unwrap();
        tokio::spawn(async move {
            let mut buf = [0u8; 64];
            let mut lost = lost;
            while let Ok((n, from)) = socket.recv_from(&mut buf).await {
                if lost > 0 {
                    lost -= 1;
                    continue;
                }
                let reply = if buf[..n] == [A2S_INFO, &CHALLENGE[5..]].concat() { INFO } else { CHALLENGE };
                let _ = socket.send_to(reply, from).await;
            }
        });
        addr
    }

    fn info() -> ServerInfo {
        ServerInfo { map: Some("cp_example".into()), name: Some("Dust Bowl 24/7".into()) }
    }

    #[tokio::test]
    async fn a_server_says_its_name_and_map() {
        assert_eq!(server_info(server(0).await, Duration::from_millis(500)).await, Some(info()));
    }

    #[tokio::test]
    async fn one_lost_packet_is_asked_again() {
        assert_eq!(server_info(server(1).await, Duration::from_millis(300)).await, Some(info()));
    }

    #[tokio::test]
    async fn a_silent_server_is_none() {
        let silent = UdpSocket::bind("127.0.0.1:0").await.unwrap();
        assert_eq!(server_info(silent.local_addr().unwrap(), Duration::from_millis(50)).await, None);
    }

    #[test]
    fn odd_answers_are_no_text() {
        assert_eq!(parse_info(b""), None);
        assert_eq!(parse_info(b"\x11"), None);
        assert_eq!(parse_info(b"\x11\0\0"), Some(ServerInfo::default()));
        assert_eq!(clean("é".repeat(MAX_TEXT + 5).as_bytes()).map(|s| s.chars().count()), Some(MAX_TEXT));
        assert_eq!(map_name("pl_upward"), "pl_upward");
    }

    #[test]
    fn reads_the_answer_of_titan_tf() {
        let game: MyGame =
            serde_json::from_str(r#"{"address":"198.51.100.7:27015","server":null,"state":"server"}"#).unwrap();
        assert_eq!((game.address.as_deref(), game.state), (Some("198.51.100.7:27015"), Place::Server));
        let later: MyGame = serde_json::from_str(r#"{"address":null,"server":null,"state":"new"}"#).unwrap();
        assert_eq!(later.state, Place::Unknown);
        let shown = CurrentGame { address: None, map: None, name: None, state: Place::Menu };
        assert_eq!(
            serde_json::to_value(shown).unwrap(),
            serde_json::json!({ "address": null, "map": null, "name": null, "state": "menu" })
        );
    }
}
