//! titan.tf pages inside the launcher window (#677): the real site page sits
//! in its own webview over the launcher's page area, so the feed, profiles
//! and the rest need no second copy here. The site refuses frames, and a
//! frame could not share the sign-in safely, so it is a native child webview.
//!
//! - It is signed in with the launcher's session (#1136), in a private profile that never reaches the
//!   disk (`incognito`): the page trades a one-time code for that session at `/api/auth/launcher/web`,
//!   so the site sets the cookie itself ([`hand_off_url`]); setting it from here left pages signed out.
//!   Signing out forgets it ([`signed_out`]).
//! - It has no launcher commands: `capabilities/main.json` grants them to the
//!   `main` webview alone.
//! - It only shows the site. Links elsewhere open in the browser, `steam://`
//!   links go through the launcher's own checks, anything else is refused
//!   ([`step`]).
//! - Windows and macOS. On Linux the page opens in the browser: placing a
//!   webview inside the window is not dependable there.

use std::time::Duration;

use serde::Deserialize;
use tauri::{AppHandle, State};
use url::Url;

use crate::account::site_url;
use crate::api;
use crate::error::{AppError, AppResult};
use crate::launcher::validate_address;
use crate::state::{AppState, Session};
use crate::window_chrome::parse_colorref;

/// The site page's webview (`native.rs`); `ping.rs` hands it the pings.
pub const VIEW_LABEL: &str = "site";

/// A page started (`true`) or finished (`false`) loading.
pub const EVENT_LOADING: &str = "site://loading";
/// The page's title.
pub const EVENT_TITLE: &str = "site://title";
/// The page asked to sign in: the launcher's own sign-in takes over.
pub const EVENT_SIGN_IN: &str = "site://sign-in";
/// The page wants to join a server: the launcher joins a listed one and asks
/// about any other (`src/components/site-connect.tsx`).
pub const EVENT_CONNECT: &str = "site://connect";
/// The page the launcher opened went to another site before it showed
/// (a redirect), so it is not shown; the UI offers to try again (#677).
pub const EVENT_FAILED: &str = "site://failed";

/// Where the site starts its Steam sign-in (`apps/web/src/lib/steam-sign-in.ts`).
const SIGN_IN_PATH: &str = "/api/auth/steam/sign-in";
/// Tells the site it is shown in the launcher (`apps/web/src/lib/launcher-shell.ts`).
const SHELL_COOKIE: &str = "titan_shell=launcher";
const THEME_COOKIE: &str = "titan_theme";
/// The site's one-time code for the launcher's session
/// (`packages/auth/src/plugins/launcher-web.ts`), under `/api`.
const WEB_CODE_PATH: &str = "/auth/launcher/web-code";
/// Where the page trades that code for the session cookie.
const HAND_OFF_PATH: &str = "/api/auth/launcher/web";
/// The page opens signed out rather than wait longer for a code.
const WEB_CODE_TIMEOUT: Duration = Duration::from_secs(10);

/// Pages the site shows in frames (`EMBED_FRAME_HOSTS` in
/// `apps/web/src/lib/csp.ts`) and Cloudflare's check. macOS asks about frames
/// with the same call as about the page itself.
const FRAME_HOSTS: [&str; 6] = [
    "www.youtube-nocookie.com",
    "player.vimeo.com",
    "www.dailymotion.com",
    "player.twitch.tv",
    "clips.twitch.tv",
    "challenges.cloudflare.com",
];

/// The page area in window coordinates (CSS pixels).
#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Area {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

impl Area {
    /// A real place on screen: finite numbers and at least one pixel big.
    pub fn check(self) -> AppResult<Self> {
        let finite = [self.x, self.y, self.width, self.height].iter().all(|v| v.is_finite() && v.abs() < 100_000.0);
        if finite && self.x >= 0.0 && self.y >= 0.0 && self.width >= 1.0 && self.height >= 1.0 {
            Ok(self)
        } else {
            Err(AppError::invalid("not a page area"))
        }
    }
}

/// What to do when the page wants to go somewhere.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Step {
    /// A page of the site: show it.
    Stay,
    /// The site's Steam sign-in: use the launcher's.
    SignIn,
    /// `steam://connect/<address>`, checked.
    Connect(String),
    /// Another site, an email address or a Steam friend request.
    Outside(Url),
    Refuse,
}

/// Decides about `target` for the site at `origin`. `frames`: the system also
/// asks about frames inside the page.
pub fn step(origin: &Url, target: &Url, frames: bool) -> Step {
    if target.scheme() == "about" {
        return Step::Stay;
    }
    if target.scheme() == origin.scheme() && target.origin() == origin.origin() {
        return if target.path() == SIGN_IN_PATH { Step::SignIn } else { Step::Stay };
    }
    let host = target.host_str().unwrap_or_default();
    if frames && target.scheme() == "https" && FRAME_HOSTS.contains(&host) {
        return Step::Stay;
    }
    match target.scheme() {
        "http" | "https" if !host.is_empty() => Step::Outside(target.clone()),
        "mailto" => Step::Outside(target.clone()),
        "steam" => steam_step(target),
        _ => Step::Refuse,
    }
}

/// Only the two Steam links the site uses; `steam://run` and the rest could
/// start programs.
fn steam_step(target: &Url) -> Step {
    let link = target.as_str();
    if let Some(address) = link.strip_prefix("steam://connect/") {
        return match validate_address(address) {
            Ok(address) => Step::Connect(address.to_owned()),
            Err(_) => Step::Refuse,
        };
    }
    match link.strip_prefix("steam://friends/add/") {
        Some(id) if id.len() == 17 && id.bytes().all(|b| b.is_ascii_digit()) => Step::Outside(target.clone()),
        _ => Step::Refuse,
    }
}

/// The page's first cookies (`Set-Cookie` lines, site host only); the site sets the session ([`hand_off_url`]).
pub fn start_cookies(origin: &Url, dark: bool) -> Vec<String> {
    let host = origin.host_str().unwrap_or_default();
    let secure = if origin.scheme() == "https" { "; Secure" } else { "" };
    vec![
        format!("{SHELL_COOKIE}; Domain={host}; Path=/; SameSite=Lax{secure}"),
        format!("{}; Domain={host}; Path=/; SameSite=Lax{secure}", theme_pair(dark)),
    ]
}

/// The launcher's `*.session_token` pair for `origin`; none when signed out or issued by another site.
pub fn session_pair(origin: &Url, session: Option<&Session>) -> Option<String> {
    let same_site = |s: &&Session| Url::parse(&s.origin).is_ok_and(|o| o.origin() == origin.origin());
    session.filter(same_site).and_then(|session| {
        session
            .cookie
            .split("; ")
            .find(|pair| pair.split('=').next().is_some_and(|name| name.ends_with(".session_token")))
            .map(str::to_owned)
    })
}

/// Whether the page needs signing in: the launcher is signed in and the page holds another session or none.
pub fn needs_hand_off(session: Option<&str>, held: Option<&str>) -> bool {
    session.is_some() && session != held
}

/// The site's sign-in link: uses up `code`, sets the session cookie, then goes on to `page`'s path and
/// query (its `#part` stays on this address and the browser keeps it across the redirect).
pub fn hand_off_url(origin: &Url, code: &str, page: &Url) -> AppResult<Url> {
    if code.len() != 48 || !code.bytes().all(|b| b.is_ascii_alphanumeric()) {
        return Err(AppError::invalid("not a sign-in code"));
    }
    if page.origin() != origin.origin() {
        return Err(AppError::invalid("not a titan.tf page"));
    }
    let mut url = origin.join(HAND_OFF_PATH).map_err(|_| AppError::invalid("not a site address"))?;
    let next = match page.query() {
        Some(query) => format!("{}?{query}", page.path()),
        None => page.path().to_owned(),
    };
    url.query_pairs_mut().append_pair("code", code).append_pair("next", &next);
    url.set_fragment(page.fragment());
    Ok(url)
}

#[derive(Deserialize)]
struct WebCode {
    code: String,
}

/// A one-time code for the launcher's session, from the site.
async fn web_code(state: &AppState) -> AppResult<String> {
    let (url, origin) = {
        let settings = state.settings.read().await;
        (settings.api_url(WEB_CODE_PATH), settings.site_origin())
    };
    let request = api::authed(state, &origin, state.http.post(url))
        .await
        .timeout(WEB_CODE_TIMEOUT)
        .header("origin", crate::auth::DEEP_LINK_ORIGIN)
        .json(&serde_json::json!({}));
    let response = api::check(request.send().await?).await?;
    let answer: WebCode = api::read_json_limited(response, 4096).await?;
    Ok(answer.code)
}

fn theme_pair(dark: bool) -> String {
    format!("{THEME_COOKIE}={}", if dark { "dark" } else { "light" })
}

/// Opens `path` in the page area, or moves the open page to it.
#[tauri::command]
pub async fn site_view_open(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
    area: Area,
    background: String,
    dark: bool,
) -> AppResult<()> {
    let origin = state.settings.read().await.site_origin();
    let page = site_url(&origin, &path)?;
    let origin = Url::parse(&origin).map_err(|_| AppError::invalid("not a site address"))?;
    let background = parse_colorref(&background).ok_or_else(|| AppError::invalid("background must be #rrggbb"))?;
    let area = area.check()?;
    let cookies = start_cookies(&origin, dark);
    let session = session_pair(&origin, state.session.read().await.as_ref());
    let held = native::held(&app);
    if !needs_hand_off(session.as_deref(), held.as_deref()) {
        return native::open(&app, &origin, page, session, &cookies, area, background);
    }
    match web_code(&state).await.and_then(|code| hand_off_url(&origin, &code, &page)) {
        Ok(entry) => native::open(&app, &origin, entry, session, &cookies, area, background),
        Err(e) => {
            log::warn!("the titan.tf page opens signed out: no sign-in code ({e})");
            native::open(&app, &origin, page, None, &cookies, area, background)
        }
    }
}

/// The launcher signed out: the open page forgets the session too.
pub fn signed_out(app: &AppHandle, origin: &str) {
    match Url::parse(origin) {
        Ok(origin) => native::signed_out(app, &origin),
        Err(_) => log::warn!("cannot sign the titan.tf page out: not a site address"),
    }
}

/// Moves the page with the launcher's layout; `None` hides it while a menu or
/// dialog of the launcher is in front.
#[tauri::command]
pub async fn site_view_place(app: AppHandle, area: Option<Area>) -> AppResult<()> {
    native::place(&app, area.map(Area::check).transpose()?)
}

/// The launcher changed its theme.
#[tauri::command]
pub async fn site_view_theme(app: AppHandle, dark: bool) -> AppResult<()> {
    native::theme(&app, dark)
}

/// One page back; false when the page is the first one.
#[tauri::command]
pub async fn site_view_back(app: AppHandle) -> AppResult<bool> {
    native::back(&app).await
}

#[tauri::command]
pub async fn site_view_reload(app: AppHandle) -> AppResult<()> {
    native::reload(&app)
}

/// The page on screen, in the system browser.
#[tauri::command]
pub async fn site_view_browser(app: AppHandle, state: State<'_, AppState>) -> AppResult<()> {
    let origin = state.settings.read().await.site_origin();
    native::open_in_browser(&app, &origin)
}

#[tauri::command]
pub async fn site_view_close(app: AppHandle) -> AppResult<()> {
    native::close(&app)
}

/// Whether the site answers and works, so an offline player sees the launcher's
/// own words instead of the webview's error page.
#[tauri::command]
pub async fn site_reachable(state: State<'_, AppState>) -> AppResult<bool> {
    let origin = state.settings.read().await.site_origin();
    let url = site_url(&origin, "/robots.txt")?;
    let ask = async { Ok::<_, AppError>(state.http.head(url).timeout(std::time::Duration::from_secs(10)).send().await?) };
    let answer = crate::api::while_reachable(&state, ask).await;
    Ok(answer.is_ok_and(|answer| !answer.status().is_server_error()))
}

/// Runs `script` in the site page when one is open (`ping.rs`, #942).
pub fn send_script(app: &AppHandle, script: &str) {
    native::send_script(app, script);
}

#[cfg(any(windows, target_os = "macos"))]
mod native;

/// Linux: the UI opens the browser instead and never gets here.
#[cfg(not(any(windows, target_os = "macos")))]
mod native {
    use tauri::AppHandle;
    use url::Url;

    use super::Area;
    use crate::error::{AppError, AppResult};

    fn unsupported<T>() -> AppResult<T> {
        Err(AppError::invalid("titan.tf pages open in your browser on this computer."))
    }

    pub fn open(_: &AppHandle, _: &Url, _: Url, _: Option<String>, _: &[String], _: Area, _: u32) -> AppResult<()> {
        unsupported()
    }
    pub fn held(_: &AppHandle) -> Option<String> {
        None
    }
    pub fn signed_out(_: &AppHandle, _: &Url) {}
    pub fn place(_: &AppHandle, _: Option<Area>) -> AppResult<()> {
        Ok(())
    }
    pub fn theme(_: &AppHandle, _: bool) -> AppResult<()> {
        Ok(())
    }
    pub async fn back(_: &AppHandle) -> AppResult<bool> {
        Ok(false)
    }
    pub fn reload(_: &AppHandle) -> AppResult<()> {
        unsupported()
    }
    pub fn open_in_browser(_: &AppHandle, _: &str) -> AppResult<()> {
        unsupported()
    }
    pub fn close(_: &AppHandle) -> AppResult<()> {
        Ok(())
    }
    pub fn send_script(_: &AppHandle, _: &str) {}
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(link: &str) -> Url {
        Url::parse(link).expect("test link")
    }

    fn at(link: &str) -> Step {
        step(&url("https://titan.tf"), &url(link), false)
    }

    #[test]
    fn site_pages_stay_and_other_sites_leave() {
        assert_eq!(at("https://titan.tf/activity"), Step::Stay);
        assert_eq!(at("https://titan.tf/u/76561198000000000?tab=x#y"), Step::Stay);
        assert_eq!(at("about:blank"), Step::Stay);
        for other in [
            "https://example.com/",
            "http://titan.tf/",
            "https://titan.tf:8443/",
            "https://titan.tf.evil.example/",
            "https://media.titan.tf/a.png",
            "mailto:help@example.com",
        ] {
            assert_eq!(at(other), Step::Outside(url(other)), "{other}");
        }
    }

    #[test]
    fn the_sites_steam_sign_in_becomes_the_launchers() {
        assert_eq!(at("https://titan.tf/api/auth/steam/sign-in?callbackURL=%2F"), Step::SignIn);
        assert_eq!(at("https://titan.tf/login?callbackURL=%2F"), Step::Stay);
    }

    #[test]
    fn only_checked_steam_links_pass() {
        assert_eq!(at("steam://connect/20.205.106.123:27015"), Step::Connect("20.205.106.123:27015".into()));
        assert_eq!(at("steam://connect/eu1.titan.tf"), Step::Connect("eu1.titan.tf".into()));
        let friend = "steam://friends/add/76561198000000000";
        assert_eq!(at(friend), Step::Outside(url(friend)));
        for bad in [
            "steam://run/440",
            "steam://rungameid/440//-novid",
            "steam://connect/1.2.3.4/+exec",
            "steam://connect/1.2.3.4%20+quit",
            "steam://friends/add/1",
            "steam://friends/add/7656119800000000x",
        ] {
            assert_eq!(at(bad), Step::Refuse, "{bad}");
        }
    }

    #[test]
    fn files_scripts_and_unknown_links_are_refused() {
        for bad in ["file:///C:/Windows/system32/calc.exe", "javascript:alert(1)", "data:text/html,x", "tf.titan.desktop://auth", "blob:https://titan.tf/1"] {
            assert_eq!(at(bad), Step::Refuse, "{bad}");
        }
    }

    #[test]
    fn video_frames_load_only_where_the_system_asks_about_frames() {
        let origin = url("https://titan.tf");
        let video = url("https://www.youtube-nocookie.com/embed/x");
        assert_eq!(step(&origin, &video, true), Step::Stay);
        assert_eq!(step(&origin, &video, false), Step::Outside(video.clone()));
        let other = url("https://example.com/frame");
        assert_eq!(step(&origin, &other, true), Step::Outside(other.clone()));
    }

    #[test]
    fn the_page_starts_with_the_shell_and_theme_cookies_only() {
        assert_eq!(
            start_cookies(&url("https://titan.tf"), true),
            [
                "titan_shell=launcher; Domain=titan.tf; Path=/; SameSite=Lax; Secure",
                "titan_theme=dark; Domain=titan.tf; Path=/; SameSite=Lax; Secure",
            ]
        );
        let local = start_cookies(&url("http://localhost:3001"), false);
        assert_eq!(local[1], "titan_theme=light; Domain=localhost; Path=/; SameSite=Lax");
    }

    #[test]
    fn the_session_goes_only_to_the_site_that_issued_it() {
        let session = Session {
            origin: "https://titan.tf".into(),
            cookie: "__Secure-hype.session_token=abc.sig%3D; __Secure-hype.session_data=cached".into(),
        };
        assert_eq!(
            session_pair(&url("https://titan.tf"), Some(&session)).as_deref(),
            Some("__Secure-hype.session_token=abc.sig%3D")
        );
        assert_eq!(session_pair(&url("http://localhost:3001"), Some(&session)), None, "another site");
        assert_eq!(session_pair(&url("https://titan.tf"), None), None, "signed out");
        let cached_only = Session { cookie: "__Secure-hype.session_data=cached".into(), ..session };
        assert_eq!(session_pair(&url("https://titan.tf"), Some(&cached_only)), None);
    }

    #[test]
    fn the_page_is_signed_in_once_per_session() {
        assert!(needs_hand_off(Some("s=1"), None), "a new page");
        assert!(needs_hand_off(Some("s=2"), Some("s=1")), "signed in again as someone else");
        assert!(!needs_hand_off(Some("s=1"), Some("s=1")), "already signed in");
        assert!(!needs_hand_off(None, Some("s=1")), "signed out");
        assert!(!needs_hand_off(None, None));
    }

    #[test]
    fn the_sign_in_link_carries_a_one_time_code_and_the_page_only() {
        let origin = url("https://titan.tf");
        let code = "a".repeat(24) + &"Z9".repeat(12);
        let link = hand_off_url(&origin, &code, &url("https://titan.tf/play?mode=mvm&x=a%26b#lobby")).expect("link");
        assert_eq!(link.origin(), origin.origin());
        assert_eq!(link.path(), "/api/auth/launcher/web");
        let pairs: Vec<(String, String)> = link.query_pairs().map(|(k, v)| (k.into_owned(), v.into_owned())).collect();
        assert_eq!(
            pairs,
            [("code".to_owned(), code.clone()), ("next".to_owned(), "/play?mode=mvm&x=a%26b".to_owned())]
        );
        assert_eq!(link.fragment(), Some("lobby"));
        assert!(!link.as_str().contains("session_token"));
        // The link stays a page of the site, so the webview follows it.
        assert_eq!(step(&origin, &link, false), Step::Stay);
        let home = hand_off_url(&origin, &code, &url("https://titan.tf/")).expect("home");
        assert_eq!(home.query(), Some(format!("code={code}&next=%2F").as_str()));
    }

    #[test]
    fn a_bad_code_or_another_sites_page_makes_no_link() {
        let origin = url("https://titan.tf");
        let page = url("https://titan.tf/play");
        let long = "a".repeat(49);
        let sneaky = format!("{}&next=//x", "a".repeat(38));
        for bad in ["", "short", long.as_str(), sneaky.as_str(), &"é".repeat(24)[..]] {
            assert!(hand_off_url(&origin, bad, &page).is_err(), "{bad}");
        }
        assert!(hand_off_url(&origin, &"a".repeat(48), &url("https://evil.example/play")).is_err());
    }

    #[test]
    fn the_page_area_must_be_on_screen() {
        let area = Area { x: 232.0, y: 48.0, width: 900.5, height: 600.0 };
        assert!(area.check().is_ok());
        assert!(Area { width: 0.0, ..area }.check().is_err());
        assert!(Area { x: -1.0, ..area }.check().is_err());
        assert!(Area { height: f64::NAN, ..area }.check().is_err());
        assert!(Area { width: f64::INFINITY, ..area }.check().is_err());
    }
}
