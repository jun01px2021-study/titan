//! mysthud's newest release on GitHub, and the list of files in its zip read
//! from the end of the file, without downloading all of it.

use std::time::{Duration, Instant};

use serde::Deserialize;

use super::Offer;
use crate::api;
use crate::content::PackFile;
use crate::error::{AppError, AppResult};
use crate::state::AppState;

/// Tests never reach the network: nothing listens there.
const LATEST: &str = if cfg!(test) {
    "http://127.0.0.1:9/latest"
} else {
    "https://api.github.com/repos/titantf/mysthud/releases/latest"
};
const ASSET: &str = "mysthud.zip";
const ASSET_PREFIX: &str = "https://github.com/titantf/mysthud/releases/download/";
const MAX_ASSET: u64 = 200 * 1024 * 1024;
const MAX_JSON: u64 = 1024 * 1024;
/// The Downloads page waits for this, so GitHub gets a moment and no more (#2475).
const TIMEOUT: Duration = Duration::from_secs(3);
const FRESH: Duration = Duration::from_secs(60 * 60);
/// How long a failed lookup is remembered.
const RETRY: Duration = Duration::from_secs(120);

#[derive(Deserialize)]
pub struct Release {
    tag_name: String,
    published_at: String,
    #[serde(default)]
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    size: u64,
    digest: Option<String>,
    browser_download_url: String,
}

/// The last lookup (inner `None`: it failed).
pub type Slot = tokio::sync::Mutex<Option<(Instant, Option<Offer>)>>;

/// The release as something to install, when it carries a usable zip.
pub fn offer(release: Release) -> Option<Offer> {
    let version = release.tag_name.trim_start_matches('v').to_owned();
    let asset = release.assets.into_iter().find(|a| a.name == ASSET)?;
    let sha256 = asset
        .digest
        .as_deref()?
        .strip_prefix("sha256:")?
        .to_ascii_lowercase();
    let valid = sha256.len() == 64
        && sha256.bytes().all(|b| b.is_ascii_hexdigit())
        && asset.size <= MAX_ASSET
        && asset.browser_download_url.starts_with(ASSET_PREFIX)
        && !version.is_empty()
        && version.len() <= 32;
    valid.then_some(Offer {
        version,
        published_at: release.published_at,
        url: asset.browser_download_url,
        size: asset.size,
        tree_hash: sha256.clone(),
        sha256,
    })
}

async fn fetch(state: &AppState) -> AppResult<Offer> {
    let response = api::check(state.http.get(LATEST).send().await?).await?;
    offer(api::read_json_limited(response, MAX_JSON).await?)
        .ok_or_else(|| AppError::invalid("mysthud's newest version has no download the launcher can use."))
}

/// The newest release, or the last one known while GitHub can't be reached.
pub async fn latest(state: &AppState) -> Option<Offer> {
    let mut slot = state.mod_release.lock().await;
    if let Some((at, found)) = slot.as_ref() {
        let keep = if found.is_some() { FRESH } else { RETRY };
        if at.elapsed() < keep {
            return found.clone();
        }
    }
    let asked = tokio::select! {
        biased;
        // Asked again once there is a connection (#1380).
        () = state.offline.unreachable() => return slot.as_ref().and_then(|(_, found)| found.clone()),
        asked = tokio::time::timeout(TIMEOUT, fetch(state)) => asked,
    };
    let found = match asked {
        Ok(Ok(offer)) => Some(offer),
        Ok(Err(e)) => {
            log::warn!("mysthud: no release information: {e}");
            None
        }
        Err(_) => {
            log::warn!("mysthud: GitHub did not answer in time");
            None
        }
    };
    // No answer doesn't take back a version that is already known.
    let found = found.or_else(|| slot.take().and_then(|(_, before)| before));
    *slot = Some((Instant::now(), found.clone()));
    found
}

/* --------------------------- files inside a zip --------------------------- */

/// Enough for the central directory of a HUD (about 100 bytes a file).
const TAIL: u64 = 256 * 1024;
const END_SIGNATURE: &[u8] = b"PK\x05\x06";
const ENTRY_SIGNATURE: &[u8] = b"PK\x01\x02";
const ENTRY_LEN: usize = 46;

fn number(bytes: &[u8], at: usize, len: usize) -> Option<usize> {
    let field = bytes.get(at..at.checked_add(len)?)?;
    Some(
        field
            .iter()
            .rev()
            .fold(0, |n, byte| (n << 8) | usize::from(*byte)),
    )
}

/// Names and sizes from the last bytes of a zip of `size` bytes.
pub fn zip_files(tail: &[u8], size: u64) -> Option<Vec<PackFile>> {
    let end = tail.windows(4).rposition(|w| w == END_SIGNATURE)?;
    let count = number(tail, end + 10, 2)?;
    let tail_start = usize::try_from(size).ok()?.checked_sub(tail.len())?;
    let mut at = number(tail, end + 16, 4)?.checked_sub(tail_start)?;
    let mut out = Vec::new();
    for _ in 0..count {
        if tail.get(at..at.checked_add(4)?)? != ENTRY_SIGNATURE {
            return None;
        }
        let name_len = number(tail, at + 28, 2)?;
        let name = tail.get(at + ENTRY_LEN..at + ENTRY_LEN + name_len)?;
        let path = std::str::from_utf8(name).ok()?;
        if super::unpack::is_game_file(path) && super::unpack::is_safe_mod_path(path) {
            out.push(PackFile {
                path: path.to_owned(),
                size: number(tail, at + 24, 4)? as u64,
            });
        }
        at += ENTRY_LEN + name_len + number(tail, at + 30, 2)? + number(tail, at + 32, 2)?;
    }
    out.sort_by(|a, b| a.path.cmp(&b.path));
    Some(out)
}

/// The files in the zip at `offer`, from its last bytes.
pub async fn list(state: &AppState, offer: &Offer) -> AppResult<Vec<PackFile>> {
    let unreadable = || AppError::invalid("The file list couldn't be read.");
    let from = offer.size.saturating_sub(TAIL);
    let last = offer.size.saturating_sub(1);
    let response = state
        .download_http
        .get(&offer.url)
        .header(reqwest::header::RANGE, format!("bytes={from}-{last}"))
        .send()
        .await?;
    // A server that ignores the range would send the whole HUD.
    if response.status() != reqwest::StatusCode::PARTIAL_CONTENT
        || response.content_length().is_none_or(|n| n > TAIL)
    {
        return Err(unreadable());
    }
    let tail = response.bytes().await?;
    zip_files(&tail, offer.size).ok_or_else(unreadable)
}
