//! GameBanana's public apiv11. It has no documentation and no key: every
//! address Titan asks lives here, so a change on GameBanana's side is fixed in
//! one place, and an answer Titan can't read becomes `GAMEBANANA_CHANGED`
//! instead of a crash.

use std::time::Duration;

use futures_util::StreamExt;
use reqwest::StatusCode;
use serde_json::Value;
use url::Url;

use crate::error::{AppError, AppResult};
use crate::state::AppState;

/// Team Fortress 2 on GameBanana.
pub const GAME_ID: u64 = 297;
/// Tests never reach the network: nothing listens there.
const BASE: &str = if cfg!(test) {
    "http://127.0.0.1:9/apiv11"
} else {
    "https://gamebanana.com/apiv11"
};
/// The only place files are downloaded from (`/dl/<file id>`).
pub const DOWNLOAD_PREFIX: &str = "https://gamebanana.com/dl/";
/// Pictures are shown only from here (the launcher's CSP allows it).
pub const IMAGE_PREFIX: &str = "https://images.gamebanana.com/";
/// Mod pages, opened in the browser.
pub const PAGE_PREFIX: &str = "https://gamebanana.com/mods/";
pub const PER_PAGE: u32 = 24;
const TIMEOUT: Duration = Duration::from_secs(12);
const MAX_JSON: usize = 4 * 1024 * 1024;

/// How the list is ordered when nothing is searched.
#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Sort {
    Popular,
    Newest,
    Updated,
    Liked,
}

impl Sort {
    pub fn param(self) -> &'static str {
        match self {
            Self::Popular => "Generic_MostDownloaded",
            Self::Newest => "Generic_Newest",
            Self::Updated => "Generic_LatestUpdated",
            Self::Liked => "Generic_MostLiked",
        }
    }
}

pub fn url(path: &str, params: &[(&str, String)]) -> String {
    match Url::parse_with_params(&format!("{BASE}/{path}"), params) {
        Ok(url) => url.into(),
        Err(_) => format!("{BASE}/{path}"),
    }
}

pub fn categories_url() -> String {
    url(
        "Mod/Categories",
        &[
            ("_idGameRow", GAME_ID.to_string()),
            ("_sSort", "a_to_z".into()),
            ("_bShowEmpty", "true".into()),
        ],
    )
}

/// Mods of the game, or of one category and the categories under it.
pub fn index_url(category: Option<u64>, sort: Sort, page: u32) -> String {
    let filter = match category {
        Some(id) => ("_aFilters[Generic_Category]", id.to_string()),
        None => ("_aFilters[Generic_Game]", GAME_ID.to_string()),
    };
    url(
        "Mod/Index",
        &[
            ("_nPage", page.to_string()),
            ("_nPerpage", PER_PAGE.to_string()),
            ("_sSort", sort.param().into()),
            filter,
        ],
    )
}

/// A text search (GameBanana answers 15 a page whatever is asked).
pub fn search_url(query: &str, page: u32) -> String {
    url(
        "Util/Search/Results",
        &[
            ("_sModelName", "Mod".into()),
            ("_sOrder", "best_match".into()),
            ("_idGameRow", GAME_ID.to_string()),
            ("_sSearchString", query.into()),
            ("_nPage", page.to_string()),
        ],
    )
}

/// A mod's page: pictures, licence, text and its files with their MD5 and
/// virus scan.
pub fn profile_url(id: u64) -> String {
    format!("{BASE}/Mod/{id}/ProfilePage")
}

/// Several mods at once, with only the `fields` asked for. GameBanana refuses
/// the whole request when it doesn't offer one of them here.
pub fn multi_url(ids: &[u64], fields: &str) -> String {
    let ids: Vec<String> = ids.iter().map(u64::to_string).collect();
    url(
        "Mod/Multi",
        &[("_csvRowIds", ids.join(",")), ("_csvProperties", fields.into())],
    )
}

pub fn download_url(file_id: u64) -> String {
    format!("{DOWNLOAD_PREFIX}{file_id}")
}

/// GameBanana can't be reached or failed: try again later.
pub fn down(why: impl std::fmt::Display) -> AppError {
    log::warn!("gamebanana: unreachable: {why}");
    AppError::Api {
        status: 503,
        code: "GAMEBANANA_DOWN".into(),
        message: "GameBanana can't be reached right now.".into(),
    }
}

/// GameBanana answered something Titan doesn't understand.
pub fn changed(why: impl std::fmt::Display) -> AppError {
    log::warn!("gamebanana: unexpected answer: {why}");
    AppError::Api {
        status: 502,
        code: "GAMEBANANA_CHANGED".into(),
        message: "GameBanana answered in a way this Titan version doesn't understand.".into(),
    }
}

/// The JSON at `url`; `None` when GameBanana answers with nothing at all,
/// which is how it says "no results" and "no such mod".
pub async fn get(state: &AppState, url: &str) -> AppResult<Option<Value>> {
    let body = match tokio::time::timeout(TIMEOUT, read(state, url)).await {
        Ok(body) => body?,
        Err(_) => return Err(down("no answer in time")),
    };
    if body.iter().all(u8::is_ascii_whitespace) {
        return Ok(None);
    }
    let value: Value = serde_json::from_slice(&body).map_err(changed)?;
    match value.get("_sErrorCode").and_then(Value::as_str) {
        Some(code) => Err(changed(format!("refused the request: {code}"))),
        None => Ok(Some(value)),
    }
}

async fn read(state: &AppState, url: &str) -> AppResult<Vec<u8>> {
    let response = state.http.get(url).send().await.map_err(down)?;
    let status = response.status();
    if status == StatusCode::NOT_FOUND {
        return Ok(Vec::new());
    }
    if status.is_server_error() || status == StatusCode::TOO_MANY_REQUESTS {
        return Err(down(status));
    }
    if !status.is_success() {
        return Err(changed(status));
    }
    let mut body = Vec::new();
    let mut stream = response.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let chunk = chunk.map_err(down)?;
        if body.len() + chunk.len() > MAX_JSON {
            return Err(changed("answer too large"));
        }
        body.extend_from_slice(&chunk);
    }
    Ok(body)
}
