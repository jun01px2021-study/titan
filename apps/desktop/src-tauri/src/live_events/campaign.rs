//! The limited campaign on Home (#1684): the feed names it from a week before
//! it opens until it closes, so the card can count down to both.

use serde::{Deserialize, Serialize};

use super::{filled, site_url};

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveCampaign {
    pub name: String,
    /// ISO time it opens; in the future while it is only announced.
    pub starts_at: String,
    /// ISO time it closes.
    pub ends_at: String,
    /// Its picture as an https URL (a site path is read on the site).
    pub image: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(super) struct CampaignWire {
    name: Option<String>,
    starts_at: Option<String>,
    ends_at: Option<String>,
    image: Option<String>,
}

/// The campaign; none without a name and both of its times.
pub(super) fn campaign_of(campaign: CampaignWire, origin: &str) -> Option<LiveCampaign> {
    Some(LiveCampaign {
        name: filled(campaign.name)?,
        starts_at: filled(campaign.starts_at)?,
        ends_at: filled(campaign.ends_at)?,
        image: site_url(campaign.image, origin),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(json: &str) -> Option<LiveCampaign> {
        let wire = serde_json::from_str(json).expect("valid campaign");
        campaign_of(wire, "https://titan.tf")
    }

    #[test]
    fn reads_the_campaign_and_its_times() {
        let campaign = read(
            r#"{"name":"New Year","startsAt":"2026-12-30T16:00:00.000Z",
                "endsAt":"2027-01-02T16:00:00.000Z","image":"/art/party.webp"}"#,
        );
        assert_eq!(
            campaign,
            Some(LiveCampaign {
                name: "New Year".into(),
                starts_at: "2026-12-30T16:00:00.000Z".into(),
                ends_at: "2027-01-02T16:00:00.000Z".into(),
                image: Some("https://titan.tf/art/party.webp".into()),
            })
        );
    }

    #[test]
    fn without_a_time_there_is_no_card() {
        assert_eq!(read(r#"{"name":"New Year","endsAt":"2027-01-02T16:00:00Z"}"#), None);
        assert_eq!(read(r#"{"name":"New Year","startsAt":"2026-12-30T16:00:00Z"}"#), None);
        assert_eq!(read(r#"{"name":" ","startsAt":"a","endsAt":"b"}"#), None);
    }
}
