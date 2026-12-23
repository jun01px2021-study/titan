//! What is live on titan.tf for the Home page (#892, #944): the legend awake
//! today, the daily raid and the community goal, from the one feed the site's
//! Play page reads too (GET /api/play/live,
//! packages/contracts/src/play-live.ts). Each part is null while its event is
//! not running, so its card hides. A part the launcher cannot read is left out
//! on its own; a failed read fails the call, so Home keeps the last good row
//! (or shows none before the first).

use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::State;

use crate::api;
use crate::error::AppResult;
use crate::state::AppState;

mod campaign;

pub use campaign::LiveCampaign;
use campaign::{campaign_of, CampaignWire};

/// The feed, relative to /api.
const FEED: &str = "/play/live";
/// The feed is a few KB (a legend with its orders, the goal's top ten).
const MAX_BYTES: u64 = 1024 * 1024;
/// How many top contributors' pictures the goal card shows.
const TOP_CONTRIBUTORS: usize = 3;

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveLegend {
    pub name: String,
    /// "IV" in "Legend IV".
    pub numeral: Option<String>,
    /// The fight's phase when it has a name, e.g. "Armour".
    pub phase_label: Option<String>,
    /// Its picture (https only).
    pub art: Option<String>,
    /// Its TF2 class ("pyro"), for the class picture when it has no art.
    pub class_name: Option<String>,
    pub health: f64,
    pub max_health: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveNext {
    pub name: String,
    pub numeral: Option<String>,
    /// ISO time the next legend wakes.
    pub wakes_at: String,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveRaid {
    pub gamemode: String,
    /// ISO time it ends (the next raid starts at 00:01 UTC the day after).
    pub ends_at: Option<String>,
    /// Gems and XP times this on its servers (the "2X" chip).
    pub multiplier: Option<f64>,
    /// Its servers that are up now.
    pub servers: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveGoal {
    pub name: String,
    pub progress: f64,
    pub goal: f64,
    pub percent: f64,
    pub participants: u64,
    pub expires_at: Option<String>,
    /// What everyone who helps gets once the goal is met.
    pub reward: Option<String>,
    /// That reward as the catalog item, for the item tile (#1113).
    pub reward_item: Option<LiveRewardItem>,
    /// What the better places get on top when the week ends (#1406).
    pub reward_top: Option<String>,
    /// The top contributors' Steam pictures (https only), at most three.
    pub avatars: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveRewardItem {
    pub name: String,
    /// Its picture as an https URL (a site path is read on the site).
    pub image: Option<String>,
    /// Its quality ("Legendary"), for the tile's colour.
    pub quality: Option<String>,
    pub description: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct LiveEvents {
    pub legend: Option<LiveLegend>,
    pub next: Option<LiveNext>,
    pub raid: Option<LiveRaid>,
    pub goal: Option<LiveGoal>,
    pub campaign: Option<LiveCampaign>,
}

// The feed as the API sends it. Each part is read on its own and every field
// is optional, so a missing or odd one leaves that card out instead of
// failing the whole row.

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct FeedWire {
    legend: Option<Value>,
    next: Option<Value>,
    raid: Option<Value>,
    goal: Option<Value>,
    campaign: Option<Value>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct LegendWire {
    name: Option<String>,
    numeral: Option<String>,
    art: Option<String>,
    class_name: Option<String>,
    health: Option<f64>,
    max_health: Option<f64>,
    status: Option<String>,
    fight: Option<FightWire>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct FightWire {
    phase_label: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct NextWire {
    name: Option<String>,
    numeral: Option<String>,
    wakes_at: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct RaidWire {
    gamemode: Option<String>,
    ends_at: Option<String>,
    multiplier: Option<f64>,
    servers: Option<u64>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct GoalWire {
    challenge_name: Option<String>,
    progress: Option<f64>,
    goal: Option<f64>,
    percent: Option<f64>,
    participants: Option<u64>,
    expires_at: Option<String>,
    reward: Option<String>,
    reward_item: Option<Value>,
    reward_top: Option<String>,
    status: Option<String>,
    top_contributors: Vec<ContributorWire>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct RewardItemWire {
    name: Option<String>,
    image: Option<String>,
    quality: Option<String>,
    description: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct ContributorWire {
    user: Option<UserWire>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct UserWire {
    avatar: Option<String>,
}

fn filled(text: Option<String>) -> Option<String> {
    text.map(|t| t.trim().to_owned()).filter(|t| !t.is_empty())
}

fn https(url: Option<String>) -> Option<String> {
    filled(url).filter(|u| u.starts_with("https://"))
}

/// An https URL as it is, a site path (`/art/…`) on the site's origin.
fn site_url(url: Option<String>, origin: &str) -> Option<String> {
    let url = filled(url)?;
    if url.starts_with('/') && !url.starts_with("//") {
        return https(Some(format!("{}{url}", origin.trim_end_matches('/'))));
    }
    https(Some(url))
}

/// The goal's reward item; nameless or unreadable is none.
fn reward_item_of(item: RewardItemWire, origin: &str) -> Option<LiveRewardItem> {
    Some(LiveRewardItem {
        name: filled(item.name)?,
        image: site_url(item.image, origin),
        quality: filled(item.quality),
        description: filled(item.description),
    })
}

/// One part of the feed in its wire shape; null or unreadable is none.
fn part<T: serde::de::DeserializeOwned>(name: &str, value: Option<Value>) -> Option<T> {
    let value = value.filter(|v| !v.is_null())?;
    match serde_json::from_value(value) {
        Ok(part) => Some(part),
        Err(error) => {
            log::debug!("live events: {name} left out: {error}");
            None
        }
    }
}

/// The legend while it is awake.
fn legend_of(legend: LegendWire) -> Option<LiveLegend> {
    if legend.status.as_deref() != Some("awake") {
        return None;
    }
    let max_health = legend.max_health.unwrap_or(0.0).max(0.0);
    Some(LiveLegend {
        name: filled(legend.name)?,
        numeral: filled(legend.numeral),
        phase_label: legend.fight.and_then(|f| filled(f.phase_label)),
        art: https(legend.art),
        class_name: filled(legend.class_name)
            .map(|c| c.to_ascii_lowercase())
            .filter(|c| c.chars().all(|ch| ch.is_ascii_lowercase())),
        health: legend.health.unwrap_or(0.0).clamp(0.0, max_health),
        max_health,
    })
}

fn next_of(next: NextWire) -> Option<LiveNext> {
    Some(LiveNext {
        name: filled(next.name)?,
        numeral: filled(next.numeral),
        wakes_at: filled(next.wakes_at)?,
    })
}

/// Today's raid; none between rotations.
fn raid_of(raid: RaidWire) -> Option<LiveRaid> {
    Some(LiveRaid {
        gamemode: filled(raid.gamemode)?,
        ends_at: filled(raid.ends_at),
        multiplier: raid.multiplier.filter(|m| m.is_finite() && *m > 0.0),
        servers: raid.servers.unwrap_or(0),
    })
}

/// The community goal while it runs; a finished or expired one is left out.
fn goal_of(goal: GoalWire, origin: &str) -> Option<LiveGoal> {
    if goal.status.as_deref() != Some("active") {
        return None;
    }
    let total = goal.goal.unwrap_or(0.0).max(0.0);
    let avatars = goal
        .top_contributors
        .into_iter()
        .filter_map(|c| https(c.user?.avatar))
        .take(TOP_CONTRIBUTORS)
        .collect();
    Some(LiveGoal {
        name: filled(goal.challenge_name)?,
        progress: goal.progress.unwrap_or(0.0).clamp(0.0, total),
        goal: total,
        percent: goal.percent.unwrap_or(0.0).clamp(0.0, 100.0),
        participants: goal.participants.unwrap_or(0),
        expires_at: filled(goal.expires_at),
        reward: filled(goal.reward),
        reward_item: part("reward item", goal.reward_item)
            .and_then(|item| reward_item_of(item, origin)),
        reward_top: filled(goal.reward_top),
        avatars,
    })
}

/// The feed's parts; `origin` is the site's, for the reward item's picture.
fn events_of(feed: FeedWire, origin: &str) -> LiveEvents {
    LiveEvents {
        legend: part("legend", feed.legend).and_then(legend_of),
        next: part("next legend", feed.next).and_then(next_of),
        raid: part("raid", feed.raid).and_then(raid_of),
        goal: part("community goal", feed.goal).and_then(|goal| goal_of(goal, origin)),
        campaign: part::<CampaignWire>("campaign", feed.campaign)
            .and_then(|campaign| campaign_of(campaign, origin)),
    }
}

/// Today's legend (and the next), raid and community goal; each is null when
/// nothing of its kind runs.
#[tauri::command]
pub async fn live_events(state: State<'_, AppState>) -> AppResult<LiveEvents> {
    let feed = api::get_json_limited::<FeedWire>(&state, FEED, MAX_BYTES).await?;
    let origin = state.settings.read().await.site_origin();
    Ok(events_of(feed, &origin))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn events(json: &str) -> LiveEvents {
        events_of(serde_json::from_str(json).expect("valid feed"), "https://titan.tf")
    }

    /// GET /api/play/live on 19 Dec 2026, trimmed.
    const LIVE: &str = r#"{
        "legend":{"art":"https://titan.tf/legends/seven/eightsheer.webp","className":"pyro",
            "fight":{"orders":[],"phase":"armour","phaseLabel":"Armour"},
            "health":4993491,"maxHealth":5000000,"name":"Eightsheer","numeral":"IV",
            "slot":4,"status":"awake","top":[],"wakesAt":"2026-12-21T12:00:00.000Z"},
        "next":{"name":"Leeroy","numeral":"V","wakesAt":"2026-12-19T13:42:51.429Z"},
        "goal":{"challengeName":"Damage Tanks","completedAt":null,
            "expiresAt":"2026-12-23T00:00:00.000Z","goal":100000000,"id":"g",
            "participants":57,"percent":20.561862,"progress":20561862,
            "reward":"Legendary chest","status":"active","week":326,"topContributors":[
                {"points":9,"user":{"avatar":"https://avatars.steamstatic.com/a.jpg","name":"A"}},
                {"points":8,"user":{"avatar":"http://example.com/b.jpg","name":"B"}},
                {"points":7,"user":null},
                {"points":6,"user":{"avatar":"https://avatars.steamstatic.com/d.jpg"}},
                {"points":5,"user":{"avatar":"https://avatars.steamstatic.com/e.jpg"}},
                {"points":4,"user":{"avatar":"https://avatars.steamstatic.com/f.jpg"}}
            ]},
        "raid":{"day":"2026-12-19","gamemode":"x1000","id":"r",
            "startedAt":"2026-12-19T00:01:00.085Z","endsAt":"2026-12-20T00:01:00.000Z",
            "multiplier":2,"servers":5}
    }"#;

    #[test]
    fn reads_the_live_feed() {
        let live = events(LIVE);
        assert_eq!(
            live.legend,
            Some(LiveLegend {
                name: "Eightsheer".into(),
                numeral: Some("IV".into()),
                phase_label: Some("Armour".into()),
                art: Some("https://titan.tf/legends/seven/eightsheer.webp".into()),
                class_name: Some("pyro".into()),
                health: 4_993_491.0,
                max_health: 5_000_000.0,
            })
        );
        assert_eq!(
            live.next,
            Some(LiveNext {
                name: "Leeroy".into(),
                numeral: Some("V".into()),
                wakes_at: "2026-12-19T13:42:51.429Z".into(),
            })
        );
        assert_eq!(
            live.raid,
            Some(LiveRaid {
                gamemode: "x1000".into(),
                ends_at: Some("2026-12-20T00:01:00.000Z".into()),
                multiplier: Some(2.0),
                servers: 5,
            })
        );
        assert_eq!(
            live.goal,
            Some(LiveGoal {
                name: "Damage Tanks".into(),
                progress: 20_561_862.0,
                goal: 100_000_000.0,
                percent: 20.561862,
                participants: 57,
                expires_at: Some("2026-12-23T00:00:00.000Z".into()),
                reward: Some("Legendary chest".into()),
                reward_item: None,
                reward_top: None,
                avatars: vec![
                    "https://avatars.steamstatic.com/a.jpg".into(),
                    "https://avatars.steamstatic.com/d.jpg".into(),
                    "https://avatars.steamstatic.com/e.jpg".into(),
                ],
            })
        );
    }

    #[test]
    fn a_quiet_day_is_all_null() {
        let quiet = events(r#"{"legend":null,"next":null,"raid":null,"goal":null}"#);
        assert_eq!(quiet, LiveEvents::default());
        assert_eq!(events("{}"), LiveEvents::default());
    }

    #[test]
    fn hide_rules_match_the_site() {
        let asleep = LIVE.replace("\"awake\"", "\"asleep\"");
        assert_eq!(events(&asleep).legend, None);
        let done = LIVE.replace("\"active\"", "\"completed\"");
        assert_eq!(events(&done).goal, None);
        let nameless = LIVE.replace("\"x1000\"", "\" \"");
        assert_eq!(events(&nameless).raid, None);
    }

    #[test]
    fn one_odd_part_hides_only_its_card() {
        let odd = r#"{"legend":{"name":5,"status":"awake"},"next":"soon",
            "raid":{"gamemode":"x1000"},"goal":[]}"#;
        let live = events(odd);
        assert_eq!((live.legend, live.next, live.goal), (None, None, None));
        assert_eq!(
            live.raid,
            Some(LiveRaid {
                gamemode: "x1000".into(),
                ends_at: None,
                multiplier: None,
                servers: 0,
            })
        );
    }

    #[test]
    fn missing_parts_stay_missing() {
        let bare = r#"{"legend":{"name":"Jun","status":"awake","className":"Medic",
            "art":"http://example.com/jun.webp","fight":{"phaseLabel":" "}},
            "next":{"name":"Leeroy"},
            "goal":{"challengeName":"X","status":"active","reward":""}}"#;
        let live = events(bare);
        let legend = live.legend.expect("Jun is awake");
        assert_eq!((legend.numeral, legend.phase_label, legend.art), (None, None, None));
        assert_eq!(legend.class_name.as_deref(), Some("medic"));
        assert_eq!(live.next, None);
        assert_eq!(live.goal.and_then(|g| g.reward), None);
    }

    #[test]
    fn reads_the_reward_item() {
        let with_item = |item: &str| {
            let json = format!(
                r#"{{"goal":{{"challengeName":"X","status":"active","rewardItem":{item}}}}}"#
            );
            events(&json).goal.and_then(|g| g.reward_item)
        };
        assert_eq!(
            with_item(
                r#"{"name":"Legendary chest","image":"/art/items/chest.webp",
                    "quality":"Legendary","description":" ","itemId":"i","type":"Crate"}"#
            ),
            Some(LiveRewardItem {
                name: "Legendary chest".into(),
                image: Some("https://titan.tf/art/items/chest.webp".into()),
                quality: Some("Legendary".into()),
                description: None,
            })
        );
        let odd = with_item(r#"{"name":"Chest","image":"//evil.example/x.png"}"#);
        assert_eq!(odd.and_then(|i| i.image), None);
        assert_eq!(with_item(r#"{"image":"/x.png"}"#), None);
        assert_eq!(with_item(r#""chest""#), None);
        assert_eq!(with_item("null"), None);
    }

    #[test]
    fn values_stay_in_range() {
        let live = events(
            r#"{"goal":{"challengeName":"X","percent":140,"progress":12,"goal":10,"status":"active"},
                "legend":{"name":"Jun","status":"awake","health":-5,"maxHealth":10,"className":"../x"},
                "raid":{"gamemode":"x1000","multiplier":-2}}"#,
        );
        let goal = live.goal.expect("active");
        assert_eq!((goal.percent, goal.progress), (100.0, 10.0));
        let legend = live.legend.expect("awake");
        assert_eq!((legend.health, legend.class_name), (0.0, None));
        assert_eq!(live.raid.and_then(|r| r.multiplier), None);
    }

    #[test]
    fn empty_events_serialize_as_nulls() {
        let json = serde_json::to_value(LiveEvents::default()).expect("serializes");
        assert_eq!(
            json,
            serde_json::json!({
                "legend": null, "next": null, "raid": null, "goal": null, "campaign": null
            })
        );
    }
}
