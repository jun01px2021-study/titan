//! "Interested" on a quiet server (#1922): how many players would play there
//! if enough others would, and the signed-in player's own answer. At five
//! titan.tf sends each of them a notice (packages/contracts/src/interested.ts).

use futures_util::future::join_all;
use serde::{Deserialize, Serialize};
use serde_json::json;
use tauri::State;

use crate::account::require_session;
use crate::api;
use crate::chat::is_object_id;
use crate::error::{AppError, AppResult};
use crate::state::AppState;

/// Relative to /api.
const PATH: &str = "/servers/interested";
/// The answer also names who is interested.
const MAX_BYTES: u64 = 256 * 1024;
/// Home shows a few servers; titan.tf is asked once for each.
const MAX_SERVERS: usize = 10;

/// What the launcher needs of titan.tf's answer.
#[derive(Debug, Deserialize)]
struct Answer {
    /// False while the server can't be played: nothing to press.
    available: bool,
    count: u32,
    mine: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Interest {
    pub server_id: String,
    pub count: u32,
    /// The signed-in player is one of them.
    pub mine: bool,
}

/// `server:<id>`, the API's name for a server here.
fn target(server_id: &str) -> AppResult<String> {
    if is_object_id(server_id) {
        Ok(format!("server:{server_id}"))
    } else {
        Err(AppError::invalid("invalid server id"))
    }
}

fn interest(server_id: &str, answer: Answer) -> Interest {
    Interest { server_id: server_id.to_owned(), count: answer.count, mine: answer.mine }
}

/// None when the server can't be played now.
async fn read(state: &AppState, server_id: &str) -> AppResult<Option<Interest>> {
    let path = format!("{PATH}?target={}", target(server_id)?);
    let answer: Answer = api::get_json_limited(state, &path, MAX_BYTES).await?;
    Ok(answer.available.then(|| interest(server_id, answer)))
}

/// The servers that answered; the first error when none did.
fn answered(answers: Vec<AppResult<Option<Interest>>>) -> AppResult<Vec<Interest>> {
    let mut found = Vec::new();
    let mut failed = None;
    let mut any = answers.is_empty();
    for answer in answers {
        match answer {
            Ok(interest) => {
                any = true;
                found.extend(interest);
            }
            Err(e) => {
                failed.get_or_insert(e);
            }
        }
    }
    match failed {
        Some(e) if !any => Err(e),
        _ => Ok(found),
    }
}

/// `GET /api/servers/interested` for each of `server_ids`; signed out too.
/// Servers that can't be played now are left out.
#[tauri::command]
pub async fn server_interest(state: State<'_, AppState>, server_ids: Vec<String>) -> AppResult<Vec<Interest>> {
    if server_ids.len() > MAX_SERVERS {
        return Err(AppError::invalid("too many servers"));
    }
    let mut asked = Vec::with_capacity(server_ids.len());
    for id in &server_ids {
        asked.push(read(&state, id));
    }
    answered(join_all(asked).await)
}

/// `POST /api/servers/interested`, or `/leave` with `on` false: the player's
/// own answer. Returns the server's new count.
#[tauri::command]
pub async fn set_server_interest(state: State<'_, AppState>, server_id: String, on: bool) -> AppResult<Interest> {
    let body = json!({ "target": target(&server_id)? });
    require_session(&state).await?;
    let path = if on { PATH.to_owned() } else { format!("{PATH}/leave") };
    let key = api::new_idempotency_key();
    let answer: Answer = api::send_json(&state, reqwest::Method::POST, &path, Some(&body), &key).await?;
    Ok(interest(&server_id, answer))
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: &str = "6b20307deaa40c38ba9df4a2";

    fn some(count: u32) -> AppResult<Option<Interest>> {
        Ok(Some(Interest { server_id: ID.into(), count, mine: false }))
    }

    #[test]
    fn only_a_server_id_becomes_a_target() {
        assert_eq!(target(ID).unwrap(), format!("server:{ID}"));
        for bad in ["", "sea1", "6b20307deaa40c38ba9df4a2&x=1", "../../core/me", "6b20307deaa40c38ba9df4aé"] {
            assert!(target(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn reads_the_answer_of_titan() {
        let body = format!(
            r#"{{"available":true,"count":2,"hidden":1,"mine":true,"people":[{{"avatar":"","flair":null,"name":"kiwi","steamId":"76561198000000001"}}],"target":"server:{ID}","title":"Titan","until":"2026-12-25T12:00:00.000Z"}}"#
        );
        let answer = serde_json::from_str::<Answer>(&body).unwrap();
        assert!(answer.available);
        let json = serde_json::to_string(&interest(ID, answer)).unwrap();
        assert_eq!(json, format!(r#"{{"serverId":"{ID}","count":2,"mine":true}}"#));
    }

    #[test]
    fn one_missing_answer_does_not_hide_the_others() {
        assert!(answered(vec![]).unwrap().is_empty());
        let mixed = answered(vec![Err(AppError::Offline), some(3), Ok(None)]).unwrap();
        assert_eq!(mixed.iter().map(|i| i.count).collect::<Vec<_>>(), [3u32]);
        assert!(answered(vec![Err(AppError::Offline), Ok(None)]).unwrap().is_empty());
        assert!(matches!(answered(vec![Err(AppError::Offline), Err(AppError::NotSignedIn)]), Err(AppError::Offline)));
    }
}
