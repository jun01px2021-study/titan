//! GameBanana's lists of TF2 hit sounds and kill sounds, and a sound's own
//! page with its files.

use serde::Serialize;
use serde_json::Value;
use url::Url;

use super::Kind;
use crate::content::mods::gamebanana::api::{self, changed, Sort, PER_PAGE};
use crate::content::mods::gamebanana::parse::{
    self, author, licence_name, number, text, time, ModFile,
};
use crate::error::AppResult;

/// Sound pages, opened in the browser.
const PAGE_PREFIX: &str = "https://gamebanana.com/sounds/";
/// The only place previews play from (the launcher's CSP allows it).
const PREVIEW_HOST: &str = "files.gamebanana.com";

/// A sound in a list.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Card {
    pub id: u64,
    pub name: String,
    pub author: String,
    pub url: String,
    /// GameBanana's own recording of it, to listen to before installing.
    pub preview: Option<String>,
    /// Unix seconds.
    pub added: i64,
    pub likes: u64,
    pub views: u64,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SoundsPage {
    pub sounds: Vec<Card>,
    pub page: u32,
    pub more: bool,
}

/// A sound's own page.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SoundPage {
    pub id: u64,
    pub name: String,
    pub author: String,
    pub licence: String,
    pub files: Vec<ModFile>,
}

pub fn page_url(id: u64) -> String {
    format!("{PAGE_PREFIX}{id}")
}

pub fn index_url(kind: Kind, query: &str, sort: Sort, page: u32) -> String {
    let mut params = vec![
        ("_nPage", page.to_string()),
        ("_nPerpage", PER_PAGE.to_string()),
        ("_sSort", sort.param().to_owned()),
        ("_aFilters[Generic_Category]", kind.category().to_string()),
    ];
    if !query.is_empty() {
        params.push(("_aFilters[Generic_Name]", format!("contains,{query}")));
    }
    api::url("Sound/Index", &params)
}

pub fn profile_url(id: u64) -> String {
    api::url(&format!("Sound/{id}/ProfilePage"), &[])
}

fn preview(v: &Value) -> Option<String> {
    let media = v.get("_aPreviewMedia")?.get("_aMetadata")?;
    let url = Url::parse(&text(media, "_sAudioUrl")).ok()?;
    let ours =
        url.scheme() == "https" && url.host_str() == Some(PREVIEW_HOST) && url.port().is_none();
    ours.then(|| url.into())
}

fn card(v: &Value) -> Option<Card> {
    let id = parse::id(v);
    let card = Card {
        id,
        name: text(v, "_sName"),
        author: author(v),
        url: page_url(id),
        preview: preview(v),
        added: time(v, "_tsDateAdded"),
        likes: number(v, "_nLikeCount"),
        views: number(v, "_nViewCount"),
    };
    let model = text(v, "_sModelName");
    let sound = model.is_empty() || model == "Sound";
    let files = v.get("_bHasFiles").and_then(Value::as_bool).unwrap_or(true);
    (id > 0 && !card.name.is_empty() && sound && files && !parse::is_hidden(v)).then_some(card)
}

/// `None` (an empty answer) is an empty page.
pub fn page(v: Option<&Value>, page: u32) -> AppResult<SoundsPage> {
    let Some(v) = v else {
        return Ok(SoundsPage {
            sounds: Vec::new(),
            page,
            more: false,
        });
    };
    let (records, more) = parse::records(v, page)?;
    Ok(SoundsPage {
        sounds: records.iter().filter_map(card).collect(),
        page,
        more,
    })
}

/// `None` when it is gone or hidden.
pub fn sound_page(v: Option<&Value>, id: u64) -> AppResult<Option<SoundPage>> {
    let Some(v) = v else {
        return Ok(None);
    };
    if !v.is_object() || parse::id(v) != id {
        return Err(changed(format!("sound {id} came back without its id")));
    }
    if parse::is_hidden(v) {
        return Ok(None);
    }
    Ok(Some(SoundPage {
        id,
        name: text(v, "_sName"),
        author: author(v),
        licence: licence_name(&text(v, "_sLicense")),
        files: parse::files(v),
    }))
}
