//! GameBanana's JSON into Titan's types. Every field may be missing or of an
//! odd type (PHP sends `[]` for an empty object, numbers as strings): such a
//! field reads as empty instead of failing the whole answer. Only an answer
//! without its main list or record is `GAMEBANANA_CHANGED`.

use serde::Serialize;
use serde_json::Value;

use super::api::{self, changed, GAME_ID, IMAGE_PREFIX, PAGE_PREFIX, PER_PAGE};
use crate::error::AppResult;

/// Longest description kept, in characters.
const MAX_TEXT: usize = 4000;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: u64,
    pub name: String,
    pub count: u64,
}

/// A mod in a list.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Card {
    pub id: u64,
    pub name: String,
    pub author: String,
    pub picture: Option<String>,
    pub category: String,
    /// Unix seconds.
    pub added: i64,
    pub updated: i64,
    pub likes: u64,
    pub views: u64,
    /// Lists leave these out ([`super::multi`]): unknown until then.
    pub downloads: Option<u64>,
    /// In a few words, see [`licence_name`].
    pub licence: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Page {
    pub mods: Vec<Card>,
    pub page: u32,
    pub more: bool,
}

/// A downloadable file of a mod.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModFile {
    pub id: u64,
    pub name: String,
    pub size: u64,
    pub added: i64,
    pub downloads: u64,
    pub md5: String,
    /// GameBanana's analysis and virus scan both passed.
    pub clean: bool,
}

/// A mod's own page.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModPage {
    pub id: u64,
    pub name: String,
    pub author: String,
    pub pictures: Vec<String>,
    pub category: String,
    pub added: i64,
    pub updated: i64,
    pub downloads: u64,
    pub likes: u64,
    pub views: u64,
    pub version: String,
    /// Plain text; empty when the author gave none.
    pub licence: String,
    /// The same in a few words, see [`licence_name`].
    pub licence_name: String,
    pub description: String,
    pub url: String,
    pub files: Vec<ModFile>,
}

pub fn text(v: &Value, key: &str) -> String {
    match v.get(key) {
        Some(Value::String(s)) => s.trim().to_owned(),
        Some(Value::Number(n)) => n.to_string(),
        _ => String::new(),
    }
}

pub fn number(v: &Value, key: &str) -> u64 {
    match v.get(key) {
        Some(Value::Number(n)) => n.as_u64().unwrap_or(0),
        Some(Value::String(s)) => s.trim().parse().unwrap_or(0),
        _ => 0,
    }
}

pub fn id(v: &Value) -> u64 {
    number(v, "_idRow")
}

pub fn time(v: &Value, key: &str) -> i64 {
    i64::try_from(number(v, key)).unwrap_or(0)
}

fn flag(v: &Value, key: &str) -> bool {
    match v.get(key) {
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_u64().is_some_and(|n| n != 0),
        _ => false,
    }
}

fn filled(v: Option<&Value>) -> bool {
    match v {
        Some(Value::Object(o)) => !o.is_empty(),
        Some(Value::Array(a)) => !a.is_empty(),
        Some(Value::String(s)) => !s.is_empty(),
        Some(Value::Bool(b)) => *b,
        _ => false,
    }
}

/// Adult, withheld, private, deleted and other games' mods stay hidden.
pub fn is_hidden(v: &Value) -> bool {
    let visibility = v.get("_sInitialVisibility").and_then(Value::as_str);
    let game = v.get("_aGame").map(|g| number(g, "_idRow"));
    flag(v, "_bIsPrivate")
        || flag(v, "_bIsTrashed")
        || flag(v, "_bIsWithheld")
        || flag(v, "_bHasContentRatings")
        || filled(v.get("_aContentRatings"))
        || visibility.is_some_and(|s| s != "show")
        || game.is_some_and(|id| id != GAME_ID)
}

/// A picture file name from GameBanana: no path, no query.
fn is_plain_name(name: &str) -> bool {
    !name.is_empty() && name.len() <= 128 && name.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
}

/// The mod's pictures as `https://images.gamebanana.com/...` addresses, the
/// `size` (530 or 220 wide) thumbnail when there is one.
fn pictures(v: &Value, size: &str) -> Vec<String> {
    let images = v
        .get("_aPreviewMedia")
        .and_then(|m| m.get("_aImages"))
        .and_then(Value::as_array);
    let sized = format!("_sFile{size}");
    images
        .into_iter()
        .flatten()
        .filter_map(|image| {
            let base = text(image, "_sBaseUrl");
            let file = [sized.as_str(), "_sFile"]
                .iter()
                .map(|key| text(image, key))
                .find(|f| !f.is_empty())?;
            let ok = base.starts_with(IMAGE_PREFIX) && !base.contains(['?', '#', '"', ' ']) && is_plain_name(&file);
            ok.then(|| format!("{}/{file}", base.trim_end_matches('/')))
        })
        .collect()
}

pub fn author(v: &Value) -> String {
    v.get("_aSubmitter").map(|s| text(s, "_sName")).unwrap_or_default()
}

fn category_name(v: &Value) -> String {
    ["_aCategory", "_aSubCategory", "_aRootCategory"]
        .iter()
        .filter_map(|key| v.get(*key))
        .map(|c| text(c, "_sName"))
        .find(|name| !name.is_empty())
        .unwrap_or_default()
}

/// The top-level categories of TF2 mods.
pub fn categories(v: &Value) -> AppResult<Vec<Category>> {
    let list = v.as_array().ok_or_else(|| changed("categories are not a list"))?;
    Ok(list
        .iter()
        .filter(|c| !flag(c, "_bIsObsolete"))
        .map(|c| Category {
            id: number(c, "_idRow"),
            name: text(c, "_sName"),
            count: number(c, "_nItemCount"),
        })
        .filter(|c| c.id > 0 && !c.name.is_empty())
        .collect())
}

fn card(v: &Value) -> Option<Card> {
    let model = text(v, "_sModelName");
    let card = Card {
        id: number(v, "_idRow"),
        name: text(v, "_sName"),
        author: author(v),
        picture: pictures(v, "220").into_iter().next(),
        category: category_name(v),
        added: time(v, "_tsDateAdded"),
        updated: time(v, "_tsDateUpdated").max(time(v, "_tsDateModified")),
        likes: number(v, "_nLikeCount"),
        views: number(v, "_nViewCount"),
        downloads: None,
        licence: String::new(),
    };
    let usable = card.id > 0 && !card.name.is_empty() && (model.is_empty() || model == "Mod");
    (usable && !is_hidden(v) && (v.get("_bHasFiles").is_none() || flag(v, "_bHasFiles"))).then_some(card)
}

/// What [`super::multi`] found about a mod in a list.
pub fn add_details(card: &mut Card, v: &Value) {
    card.downloads = v
        .get("_nDownloadCount")
        .map(|_| number(v, "_nDownloadCount"));
    card.licence = licence_name(&text(v, "_sLicense"));
    let category = category_name(v);
    if !category.is_empty() {
        card.category = category;
    }
}

/// A licence in a few words: the Creative Commons one it links to, "Own
/// terms" when the author wrote something else, empty when there is none.
pub fn licence_name(html: &str) -> String {
    let lower = html.to_ascii_lowercase();
    let after = |start: &str| {
        let rest = lower.split_once(start)?.1;
        let mut parts = rest
            .split(|c: char| !(c.is_ascii_alphanumeric() || "-.".contains(c)))
            .filter(|part| !part.is_empty());
        let (code, version) = (parts.next()?, parts.next()?);
        version
            .starts_with(|c: char| c.is_ascii_digit())
            .then(|| (code.to_uppercase(), version.to_owned()))
    };
    if let Some((code, version)) = after("creativecommons.org/licenses/") {
        return format!("CC {code} {version}");
    }
    if let Some((_, version)) = after("creativecommons.org/publicdomain/") {
        return format!("CC0 {version}");
    }
    let own = plain(html);
    if own.is_empty() || own.eq_ignore_ascii_case("n/a") {
        String::new()
    } else {
        "Own terms".to_owned()
    }
}

/// What a page of a list holds, and whether there are more pages.
pub fn records(v: &Value, page: u32) -> AppResult<(&[Value], bool)> {
    let records = v
        .get("_aRecords")
        .and_then(Value::as_array)
        .ok_or_else(|| changed("no _aRecords in a list"))?;
    let meta = v.get("_aMetadata").unwrap_or(&Value::Null);
    let total = number(meta, "_nRecordCount");
    let per_page = match number(meta, "_nPerpage") {
        0 => u64::from(PER_PAGE),
        n => n,
    };
    let complete = meta.get("_bIsComplete").is_none_or(|_| flag(meta, "_bIsComplete"));
    let more = !records.is_empty() && (!complete || u64::from(page) * per_page < total);
    Ok((records, more))
}

/// A page of mods from `Mod/Index` or a search; `None` (an empty answer) is
/// an empty page.
pub fn page(v: Option<&Value>, page: u32) -> AppResult<Page> {
    let Some(v) = v else {
        return Ok(Page { mods: Vec::new(), page, more: false });
    };
    let (records, more) = records(v, page)?;
    Ok(Page {
        mods: records.iter().filter_map(card).collect(),
        page,
        more,
    })
}

fn file(v: &Value) -> Option<ModFile> {
    let id = number(v, "_idRow");
    let md5 = text(v, "_sMd5Checksum").to_ascii_lowercase();
    let file = ModFile {
        id,
        name: text(v, "_sFile"),
        size: number(v, "_nFilesize"),
        added: time(v, "_tsDateAdded"),
        downloads: number(v, "_nDownloadCount"),
        clean: text(v, "_sAvResult") == "clean"
            && text(v, "_sAnalysisResult") == "ok"
            && md5.len() == 32
            && md5.bytes().all(|b| b.is_ascii_hexdigit()),
        md5,
    };
    // Only files GameBanana itself serves from /dl/<id>.
    let served = text(v, "_sDownloadUrl") == api::download_url(id);
    (id > 0 && served && !file.name.is_empty() && !flag(v, "_bIsArchived")).then_some(file)
}

/// The files of a mod that can be downloaded.
pub fn files(v: &Value) -> Vec<ModFile> {
    let files = v.get("_aFiles").and_then(Value::as_array);
    files.into_iter().flatten().filter_map(file).collect()
}

/// HTML from GameBanana as plain text: tags dropped, breaks kept, the
/// common entities decoded.
pub fn plain(html: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut rest = html;
    while let Some(start) = rest.find('<') {
        out.push_str(&rest[..start]);
        let Some(end) = rest[start..].find('>') else {
            rest = "";
            break;
        };
        let tag = rest[start + 1..start + end].trim_start_matches('/').to_ascii_lowercase();
        if ["br", "p", "div", "li", "h1", "h2", "h3", "ul", "ol"]
            .iter()
            .any(|t| tag == *t || tag.starts_with(&format!("{t} ")) || tag.starts_with(&format!("{t}/")))
        {
            out.push('\n');
        }
        rest = &rest[start + end + 1..];
    }
    out.push_str(rest);
    let decoded = out
        .replace("&nbsp;", " ")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&#039;", "'")
        .replace("&amp;", "&");
    // One blank line at most between paragraphs.
    let mut joined = String::new();
    let mut gap = false;
    for line in decoded.lines().map(str::trim) {
        if line.is_empty() {
            gap = !joined.is_empty();
            continue;
        }
        if !joined.is_empty() {
            joined.push_str(if gap { "\n\n" } else { "\n" });
        }
        joined.push_str(line);
        gap = false;
    }
    joined.chars().take(MAX_TEXT).collect()
}

/// A mod's page; `None` when it is gone or hidden.
pub fn mod_page(v: Option<&Value>, id: u64) -> AppResult<Option<ModPage>> {
    let Some(v) = v else {
        return Ok(None);
    };
    if !v.is_object() || number(v, "_idRow") != id {
        return Err(changed(format!("mod {id} came back without its id")));
    }
    if is_hidden(v) {
        return Ok(None);
    }
    let licence = text(v, "_sLicense");
    Ok(Some(ModPage {
        id,
        name: text(v, "_sName"),
        author: author(v),
        pictures: pictures(v, "530"),
        category: category_name(v),
        added: time(v, "_tsDateAdded"),
        updated: time(v, "_tsDateUpdated").max(time(v, "_tsDateModified")),
        downloads: number(v, "_nDownloadCount"),
        likes: number(v, "_nLikeCount"),
        views: number(v, "_nViewCount"),
        version: text(v, "_sVersion"),
        licence_name: licence_name(&licence),
        licence: plain(&licence),
        description: plain(&text(v, "_sText")),
        url: format!("{PAGE_PREFIX}{id}"),
        files: files(v),
    }))
}
