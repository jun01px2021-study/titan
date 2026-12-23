//! What a key trades for in refined metal (#844), for the price card of the
//! TF2 tools: the median of the current backpack.tf listings, which titan.tf
//! reads and keeps (packages/contracts/src/tf2-trading/key-price.ts). While
//! titan.tf can't be reached the last answer is shown again, with its age.

use serde::{Deserialize, Serialize};
use tauri::State;

use crate::api;
use crate::error::AppResult;
use crate::offline::Keep;
use crate::state::AppState;

/// Relative to /api.
const PATH: &str = "/tf2/trading/key-price";
/// The answer is some hundred bytes.
const MAX_BYTES: u64 = 16 * 1024;

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Price {
    /// How many listings the median was taken from.
    pub listings: u64,
    /// One key in scrap; nine scrap are one refined metal.
    pub scrap: f64,
    pub updated_at: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
pub struct Source {
    pub name: String,
    pub url: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
pub struct KeyPrice {
    /// Null while nobody knows a price.
    pub key: Option<Price>,
    pub source: Source,
}

#[tauri::command]
pub async fn key_price(state: State<'_, AppState>) -> AppResult<KeyPrice> {
    Ok(api::get_kept(&state, PATH, MAX_BYTES, Keep::Public).await?.value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_answer_of_titan() {
        let source = r#""source":{"name":"backpack.tf","url":"https://backpack.tf/stats"}"#;
        let priced = format!(r#"{{"key":{{"listings":40,"scrap":569.5,"updatedAt":"2026-12-23T10:00:00.000Z"}},{source}}}"#);
        let price = serde_json::from_str::<KeyPrice>(&priced).unwrap();
        assert_eq!(price.key.as_ref().map(|key| (key.listings, key.scrap)), Some((40, 569.5)));
        assert_eq!(serde_json::to_string(&price).unwrap(), priced);
        let unknown = serde_json::from_str::<KeyPrice>(&format!(r#"{{"key":null,{source}}}"#)).unwrap();
        assert_eq!(unknown.key, None);
    }
}
