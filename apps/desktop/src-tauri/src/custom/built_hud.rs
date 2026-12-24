//! HUDs made in the launcher's builder (#584). titan.tf turns the layout into
//! TF2's files, and they go into `tf/custom` in a folder of their own while
//! the HUD that was in use is parked ([`swap`](super::swap)). The layout and
//! its fonts stay in that folder, so the HUD opens in the builder again.
//! The last HUD that was built is kept, ready for when TF2 is closed.

use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use reqwest::header::CONTENT_TYPE;
use serde::Serialize;
use tauri::State;

use self::design::Design;
use self::game_fonts::GameFont;
use self::unpacked::Unpacked;
use super::swap::{Incoming, Swap};
use super::{archive, dirs_for, entry_files, huds};
use crate::content::manifest::PACK_PREFIX;
use crate::error::{AppError, AppResult};
use crate::fsutil;
use crate::state::{AppState, JOB_BUILT_HUD};
use crate::steam::running::{self, check_closed, Running};
use crate::tf2::Tf2Install;
use crate::{api, auth};

pub mod design;
mod game_fonts;
mod unpacked;

/// The largest HUD titan.tf sends (`TF2_HUD_LIMITS.zipBytes`).
const MAX_ZIP: u64 = 3 * 1024 * 1024;

/// A HUD as titan.tf built it, with what it was built from.
struct Ready {
    design: Design,
    zip: Vec<u8>,
}

/// The last HUD that was built.
#[derive(Default)]
pub struct Slot(Mutex<Option<Arc<Ready>>>);

impl Slot {
    fn get(&self, design: &Design) -> Option<Arc<Ready>> {
        let kept = self.0.lock().ok()?;
        kept.as_ref().filter(|ready| ready.design == *design).cloned()
    }

    fn keep(&self, ready: &Arc<Ready>) {
        if let Ok(mut kept) = self.0.lock() {
            *kept = Some(Arc::clone(ready));
        }
    }
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Installed {
    /// Its folder in `tf/custom`.
    pub folder: String,
    /// The entries that were in use before.
    pub parked: Vec<String>,
}

/// The HUD of this design: the one that is ready, or built by titan.tf now.
async fn build(state: &AppState, slot: &Slot, design: Design) -> AppResult<Arc<Ready>> {
    if let Some(ready) = slot.get(&design) {
        return Ok(ready);
    }
    let (kind, body) = design.request()?;
    let (url, origin) = {
        let settings = state.settings.read().await;
        (settings.api_url("/hud/compile"), settings.site_origin())
    };
    let request = api::authed(state, &origin, state.http.post(url))
        .await
        .timeout(api::WRITE_TIMEOUT)
        .header("origin", auth::DEEP_LINK_ORIGIN)
        .header(CONTENT_TYPE, kind)
        .body(body);
    let response = api::write(state, request).await?;
    let zip = api::read_limited(response, MAX_ZIP).await?;
    // Only one that can be installed is kept.
    Unpacked::read(&zip)?;
    let ready = Arc::new(Ready { design, zip });
    slot.keep(&ready);
    Ok(ready)
}

/// Links count as they are, also when they lead nowhere.
fn exists(path: &Path) -> bool {
    std::fs::symlink_metadata(path).is_ok()
}

/// A folder in `tf/custom` that nothing else has: a HUD in `parked` leaves
/// its own. Never one of the Titan packs' names.
fn free_folder(tf2: &Tf2Install, folder: &str, parked: &[String]) -> AppResult<String> {
    let folder = if folder.starts_with(PACK_PREFIX) {
        format!("my-{folder}")
    } else {
        folder.to_owned()
    };
    let free = |name: &String| {
        parked.iter().any(|gone| gone.eq_ignore_ascii_case(name)) || !exists(&tf2.custom_dir.join(name))
    };
    let found = std::iter::once(folder.clone())
        .chain((2..100).map(|n| format!("{folder}-{n}")))
        .find(free);
    found.ok_or(AppError::AlreadyExists(folder))
}

/// Puts the HUD in `tf/custom` and parks every HUD that is on, also an older
/// one with the same name. All of it, or nothing.
async fn install(state: &AppState, ready: Arc<Ready>, running: Running) -> AppResult<Installed> {
    check_closed(running)?;
    let tf2 = state.tf2().await?;
    let _guard = state.begin_job(JOB_BUILT_HUD)?;
    let staging = tf2.staging_dir().join("built-hud");
    let done = place(state, &tf2, &staging, ready, running).await;
    if let Err(e) = fsutil::remove_dir_if_exists(&staging) {
        log::warn!("huds: {e}");
    }
    done
}

async fn place(
    state: &AppState,
    tf2: &Tf2Install,
    staging: &Path,
    ready: Arc<Ready>,
    running: Running,
) -> AppResult<Installed> {
    let huds = huds::listed(tf2.clone()).await?;
    let parked: Vec<String> = huds.into_iter().filter(|h| h.enabled).map(|h| h.name).collect();
    let next = staging.to_path_buf();
    let folder = tokio::task::spawn_blocking(move || -> AppResult<String> {
        fsutil::remove_dir_if_exists(&next)?;
        let hud = Unpacked::read(&ready.zip)?;
        hud.write(&next)?;
        ready.design.write(&next)?;
        Ok(hud.folder)
    })
    .await??;
    let folder = free_folder(tf2, &folder, &parked)?;
    let target = tf2.custom_dir.join(&folder);
    let swap = Swap::start(state, tf2, running, &parked, Incoming::Download(folder.clone())).await?;
    // A rename would put it over something else.
    let moved = if exists(&target) {
        Err(AppError::AlreadyExists(folder.clone()))
    } else {
        fsutil::rename_retry_async(staging, &target).await
    };
    if let Err(e) = moved {
        swap.undo().await;
        return Err(e);
    }
    swap.finish().await;
    log::info!("huds: {folder} from the builder is in use, parked: {parked:?}");
    Ok(Installed { folder, parked })
}

/// Builds the HUD of the builder and makes it the one in use. While TF2 runs
/// it is built and kept, and the answer is `GAME_RUNNING`.
#[tauri::command]
pub async fn install_built_hud(
    state: State<'_, AppState>,
    slot: State<'_, Slot>,
    design: Design,
) -> AppResult<Installed> {
    let ready = build(&state, &slot, design).await?;
    huds::recover(&state).await;
    install(&state, ready, running::tf2_running).await
}

/// Saves the HUD of the builder as a zip that unpacks into `tf/custom`.
#[tauri::command]
pub async fn save_built_hud(
    state: State<'_, AppState>,
    slot: State<'_, Slot>,
    design: Design,
    dest: PathBuf,
) -> AppResult<()> {
    archive::check_dest(&dest)?;
    let ready = build(&state, &slot, design).await?;
    tokio::task::spawn_blocking(move || save(&dest, &ready.zip)).await?
}

/// Saves a layout as a file the builder opens, here and on titan.tf.
#[tauri::command]
pub async fn save_hud_layout(dest: PathBuf, layout: String) -> AppResult<()> {
    design::check_layout(&layout)?;
    if !dest.extension().is_some_and(|e| e.eq_ignore_ascii_case("json")) {
        return Err(AppError::invalid("The file name must end with .json."));
    }
    tokio::task::spawn_blocking(move || save(&dest, layout.as_bytes())).await?
}

/// `dest` only appears, or is replaced, once it is complete.
fn save(dest: &Path, data: &[u8]) -> AppResult<()> {
    let mut tmp = dest.as_os_str().to_owned();
    tmp.push(".tmp");
    let tmp = PathBuf::from(tmp);
    let written = std::fs::write(&tmp, data).and_then(|()| std::fs::rename(&tmp, dest));
    if written.is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
    Ok(written?)
}

/// The layout and fonts of a HUD made here, to open it in the builder.
#[tauri::command]
pub async fn read_built_hud(state: State<'_, AppState>, name: String, enabled: bool) -> AppResult<Design> {
    let (dir, _) = dirs_for(&state.tf2().await?, enabled);
    tokio::task::spawn_blocking(move || read(&dir, &name)).await?
}

/// TF2's own fonts for the builder's board, as far as this TF2 has them.
#[tauri::command]
pub async fn tf2_hud_fonts(state: State<'_, AppState>) -> AppResult<Vec<GameFont>> {
    let tf2 = state.tf2().await?;
    Ok(tokio::task::spawn_blocking(move || game_fonts::read(&tf2.tf_dir)).await?)
}

fn read(dir: &Path, name: &str) -> AppResult<Design> {
    let files = entry_files(dir, name)?;
    files
        .first()
        .and_then(|folder| Design::read(folder))
        .ok_or_else(|| AppError::invalid("This HUD was not made in the builder, so it can't be opened there."))
}

#[cfg(test)]
mod tests;
