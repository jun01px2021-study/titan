//! Between what the page shows (`on`, `off`, a number, a choice's id) and
//! what TF2's console takes, for a setting of the [`table`](super::table).

use super::table::{Kind, Setting};

/// Whether TF2 would treat both values the same (`90` and `90.000000`).
pub fn same(a: &str, b: &str) -> bool {
    match (a.trim().parse::<f64>(), b.trim().parse::<f64>()) {
        (Ok(a), Ok(b)) => (a - b).abs() < 1e-4,
        _ => a.trim().eq_ignore_ascii_case(b.trim()),
    }
}

/// `0.75`, not `0.7500000001`.
fn number(value: f64) -> String {
    format!("{}", (value * 10_000.0).round() / 10_000.0)
}

impl Setting {
    /// What each cvar gets for a value from the page (`on`, `off`, a number
    /// or a choice's id); none when the setting can't have that value.
    pub fn values(&self, value: &str) -> Option<Vec<String>> {
        match &self.kind {
            Kind::Switch { on, off } => match value {
                "on" => Some(vec![(*on).to_owned()]),
                "off" => Some(vec![(*off).to_owned()]),
                _ => None,
            },
            Kind::Slider { min, max, step } => {
                let asked = value
                    .parse::<f64>()
                    .ok()
                    .filter(|v| (*min..=*max).contains(v))?;
                Some(vec![number(
                    (min + ((asked - min) / step).round() * step).min(*max),
                )])
            }
            Kind::Choice(choices) => {
                let choice = choices.iter().find(|c| c.id == value)?;
                Some(choice.values.iter().map(|v| (*v).to_owned()).collect())
            }
        }
    }

    /// The other way round: what the page shows for these values. None when
    /// they are no choice of the launcher's.
    pub fn shown(&self, values: &[&str]) -> Option<String> {
        let first = *values.first()?;
        match &self.kind {
            Kind::Switch { on, .. } => {
                // TF2 takes any number but 0 for a yes.
                let yes = !same(first, "0") && !first.trim().is_empty();
                Some(if yes == (*on == "1") { "on" } else { "off" }.to_owned())
            }
            Kind::Slider { .. } => first
                .trim()
                .parse::<f64>()
                .ok()
                .filter(|v| v.is_finite())
                .map(number),
            Kind::Choice(choices) => choices
                .iter()
                .find(|c| {
                    c.values.len() == values.len()
                        && c.values.iter().zip(values).all(|(a, b)| same(a, b))
                })
                .map(|c| c.id.to_owned()),
        }
    }
}
