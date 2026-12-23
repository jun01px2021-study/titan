//! Downloads, Game settings (#844): common TF2 settings as switches, sliders
//! and lists.
//!
//! The launcher writes one file of its own, `tf/cfg/titan-launcher.cfg`
//! ([`file`]), and starts TF2 with `+exec titan-launcher`. That runs after
//! the player's `autoexec.cfg`, so a pick here wins over a line there; the
//! page says when both set the same thing. `autoexec.cfg` and `config.cfg`
//! are only ever read ([`cfg`]).
//!
//! Only PLAY can carry options. A join is a `steam://connect/` link: with TF2
//! closed it starts the game without the file, with what TF2 saved from the
//! last PLAY. Idle mode has options of its own and leaves the file out.

mod cfg;
mod file;
mod table;
#[cfg(test)]
mod tests;
mod value;

use std::sync::{Mutex, PoisonError};

use serde::Serialize;
use tauri::State;

use self::cfg::Known;
use self::file::Managed;
use self::table::{Group, Kind, Setting, SETTINGS};
use crate::error::{AppError, AppResult};
use crate::fsutil;
use crate::settings::MAX_LAUNCH_OPTIONS;
use crate::state::AppState;
use crate::steam::running::tf2_running;
use crate::tf2::Tf2Install;

/// Steam's options hold the player's own, the file and a server to join.
const ROOM_TO_JOIN: usize = " +connect [ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff]:65535".len();

/// One reader or writer of the file at a time.
static ONE: Mutex<()> = Mutex::new(());

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "lowercase", tag = "type")]
pub enum Control {
    Switch,
    Slider { min: f64, max: f64, step: f64 },
    Choice { options: Vec<&'static str> },
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameSetting {
    pub id: &'static str,
    pub group: Group,
    pub control: Control,
    /// `on`, `off`, a number or an option; none when TF2 has values of the
    /// player's own that are no option.
    pub value: Option<String>,
    /// What it goes back to.
    pub before: Option<String>,
    pub changed: bool,
    /// The player's `autoexec.cfg` sets it too.
    pub in_autoexec: bool,
    /// TF2 doesn't save it: it only counts when PLAY starts TF2.
    pub play_only: bool,
}

/// What the page shows.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameSettings {
    pub settings: Vec<GameSetting>,
    /// The player's own launch options leave no room for the file, so PLAY
    /// starts TF2 without it.
    pub too_long: bool,
}

enum Change {
    Look,
    Set(&'static Setting, Vec<String>),
    /// One setting, or all of them.
    Reset(Option<&'static Setting>),
}

fn view(setting: &'static Setting, file: &Managed, known: &Known) -> GameSetting {
    let cvars = setting.cvars;
    let now: Vec<&str> = cvars.iter().map(|c| file.value(c, known)).collect();
    let before: Vec<&str> = cvars.iter().map(|c| file.before(c, known)).collect();
    GameSetting {
        id: setting.id,
        group: setting.group,
        control: match &setting.kind {
            Kind::Switch { .. } => Control::Switch,
            Kind::Slider { min, max, step } => Control::Slider {
                min: *min,
                max: *max,
                step: *step,
            },
            Kind::Choice(choices) => Control::Choice {
                options: choices.iter().map(|c| c.id).collect(),
            },
        },
        value: setting.shown(&now),
        before: setting.shown(&before),
        changed: cvars.iter().any(|c| file.is_set(c)),
        in_autoexec: cvars.iter().any(|c| known.autoexec.contains(c.name)),
        play_only: cvars.iter().all(|c| !c.saved),
    }
}

fn known(tf2: &Tf2Install) -> AppResult<Known> {
    Known::read(tf2)
        .map_err(|e| fsutil::wrap("cannot read", &cfg::cfg_dir(tf2).join("config.cfg"), e))
}

fn apply(tf2: &Tf2Install, running: Option<bool>, change: Change) -> AppResult<Vec<GameSetting>> {
    let _one = ONE.lock().unwrap_or_else(PoisonError::into_inner);
    let known = known(tf2)?;
    let old = Managed::read(tf2)?;
    let mut file = old.clone();
    file.prune(&known, running);
    let only_look = matches!(change, Change::Look);
    match change {
        Change::Look => {}
        Change::Set(setting, values) => {
            for (cvar, value) in setting.cvars.iter().zip(&values) {
                file.set(cvar, value, &known, running);
            }
        }
        Change::Reset(one) => {
            for setting in SETTINGS
                .iter()
                .filter(|s| one.is_none_or(|one| one.id == s.id))
            {
                for cvar in setting.cvars {
                    file.reset(cvar, &known, running);
                }
            }
        }
    }
    if file != old {
        match file.write(tf2) {
            // The tidying up is tried again next time.
            Err(e) if only_look => log::warn!("game settings: {e}"),
            done => done?,
        }
    }
    Ok(SETTINGS.iter().map(|s| view(s, &file, &known)).collect())
}

/// Whether a TF2 that starts now has something to take from the file.
fn before_start(tf2: &Tf2Install, running: Option<bool>) -> AppResult<bool> {
    if running == Some(true) {
        return Ok(false);
    }
    let _one = ONE.lock().unwrap_or_else(PoisonError::into_inner);
    let old = Managed::read(tf2)?;
    if old.is_empty() {
        return Ok(false);
    }
    let mut file = old.clone();
    file.prune(&known(tf2)?, running);
    file.started();
    if file != old {
        file.write(tf2)?;
    }
    Ok(!file.is_empty())
}

/// The options with the file added, where they still fit.
fn with_exec(options: &str) -> Option<String> {
    let with = format!("{} +exec {}", options.trim(), file::NAME);
    let with = with.trim_start();
    (with.len() + ROOM_TO_JOIN <= MAX_LAUNCH_OPTIONS).then(|| with.to_owned())
}

/// PLAY's options with the launcher's file in them, or `None` when TF2 has
/// nothing to take from it. A problem with the file never stops PLAY.
pub async fn play_options(
    state: &AppState,
    options: &str,
    running: Option<bool>,
) -> Option<String> {
    let tf2 = state.tf2().await.ok()?;
    // Asked first: a file TF2 won't run isn't noted as started with.
    let Some(with) = with_exec(options) else {
        log::warn!("game settings: the launch options leave no room for them");
        return None;
    };
    let asked = tokio::task::spawn_blocking(move || before_start(&tf2, running)).await;
    match asked.map_err(AppError::from).and_then(|has| has) {
        Ok(has) => has.then_some(with),
        Err(e) => {
            log::warn!("game settings: TF2 starts without them: {e}");
            None
        }
    }
}

async fn run(state: &AppState, change: Change) -> AppResult<GameSettings> {
    let tf2 = state.tf2().await?;
    let too_long = with_exec(&state.settings.read().await.launch_options).is_none();
    let settings =
        tokio::task::spawn_blocking(move || apply(&tf2, tf2_running(), change)).await??;
    Ok(GameSettings { settings, too_long })
}

fn named(id: &str) -> AppResult<&'static Setting> {
    table::find(id).ok_or_else(|| AppError::NotFound(format!("game setting {id}")))
}

#[tauri::command]
pub async fn get_game_settings(state: State<'_, AppState>) -> AppResult<GameSettings> {
    run(&state, Change::Look).await
}

/// `value`: `on`, `off`, a number or an option's id.
#[tauri::command]
pub async fn set_game_setting(
    state: State<'_, AppState>,
    id: String,
    value: String,
) -> AppResult<GameSettings> {
    let setting = named(&id)?;
    let values = setting
        .values(&value)
        .ok_or_else(|| AppError::invalid("That setting can't have this value."))?;
    let all = run(&state, Change::Set(setting, values)).await?;
    log::info!("game settings: {id} is {value:?}");
    Ok(all)
}

/// Puts one setting back to what it was before, or every one without `id`.
#[tauri::command]
pub async fn reset_game_settings(
    state: State<'_, AppState>,
    id: Option<String>,
) -> AppResult<GameSettings> {
    let one = id.as_deref().map(named).transpose()?;
    let all = run(&state, Change::Reset(one)).await?;
    log::info!("game settings: {} put back", id.as_deref().unwrap_or("all"));
    Ok(all)
}
