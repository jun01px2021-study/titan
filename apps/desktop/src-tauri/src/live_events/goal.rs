//! The community goal on Home (#944): the week that runs, and one whose goal
//! was met early while it is in Overtime (#1970).

use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::{filled, https, part, site_url};

/// How many top contributors' pictures the goal card shows.
const TOP_CONTRIBUTORS: usize = 3;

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
    /// The stages after the goal, while the week is in Overtime (#1970).
    pub overtime: Option<LiveOvertime>,
    /// The signed-in player's own points this week; none without any (#1113).
    pub your_points: Option<f64>,
    /// The top contributors' Steam pictures (https only), at most three.
    pub avatars: Vec<String>,
}

/// A met goal's Overtime (#1970), in the site's own shape
/// (packages/contracts/src/community-overtime.ts).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveOvertime {
    /// Everyone's points since the goal was met.
    pub points: f64,
    pub started_at: String,
    pub stages: Vec<LiveOvertimeStage>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveOvertimeStage {
    pub stage: u64,
    pub share: f64,
    pub points: f64,
    pub chests: Vec<LiveOvertimeChests>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveOvertimeChests {
    pub count: u64,
    pub tier: String,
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

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(super) struct GoalWire {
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
    overtime: Option<Value>,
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

/// The goal's reward item; nameless or unreadable is none.
fn reward_item_of(item: RewardItemWire, origin: &str) -> Option<LiveRewardItem> {
    Some(LiveRewardItem {
        name: filled(item.name)?,
        image: site_url(item.image, origin),
        quality: filled(item.quality),
        description: filled(item.description),
    })
}

/// The community goal while it runs, and a met one while it is in Overtime;
/// any other finished or expired one is left out.
pub(super) fn goal_of(goal: GoalWire, origin: &str) -> Option<LiveGoal> {
    let overtime =
        part::<LiveOvertime>("overtime", goal.overtime).filter(|o| !o.stages.is_empty());
    let shown = match goal.status.as_deref() {
        Some("active") => true,
        Some("completed") => overtime.is_some(),
        _ => false,
    };
    if !shown {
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
        overtime,
        your_points: None,
        avatars,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(json: &str) -> Option<LiveGoal> {
        let wire = serde_json::from_str(json).expect("valid goal");
        goal_of(wire, "https://titan.tf")
    }

    #[test]
    fn reads_the_reward_item() {
        let with_item = |item: &str| {
            read(&format!(r#"{{"challengeName":"X","status":"active","rewardItem":{item}}}"#))
                .and_then(|g| g.reward_item)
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
    fn a_met_goal_stays_while_in_overtime() {
        let feed = |status: &str, overtime: &str| {
            read(&format!(
                r#"{{"challengeName":"Win Waves","progress":573,"goal":550,
                    "percent":100,"status":"{status}","overtime":{overtime}}}"#
            ))
        };
        let running = r#"{"points":23,"startedAt":"2026-12-24T17:36:00.000Z","stages":[
            {"stage":1,"share":50,"points":275,"chests":[{"count":1,"tier":"uncommon"}]}]}"#;
        let goal = feed("completed", running).expect("in Overtime");
        assert_eq!((goal.progress, goal.percent), (550.0, 100.0));
        let overtime = goal.overtime.expect("stages");
        assert_eq!((overtime.points, overtime.stages[0].points), (23.0, 275.0));
        assert_eq!(overtime.stages[0].chests[0].tier, "uncommon");
        assert_eq!(feed("completed", "null"), None);
        assert_eq!(feed("completed", r#"{"points":1}"#), None);
        assert_eq!(feed("expired", running), None);
    }
}
