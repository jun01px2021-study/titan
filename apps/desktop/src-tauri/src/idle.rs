//! Idle mode (#1211): TF2 without sound, at low priority and minimized
//! (Windows), joins a titan server the player picks.
//!
//! Start goes through Steam's own `-applaunch` like PLAY (`launcher::Ask`),
//! with Valve's own launch options only ([`IDLE_OPTIONS`] and `+connect`):
//! nothing is injected, no game file changes, never `-insecure`, and the
//! options the player saved in Steam stay as they are. Once TF2 is up,
//! Windows is asked which options it got ([`observe`], #1593). When the
//! server is missing, or Windows won't tell, the launcher says so and logs it
//! (never the player's own options).
//!
//! Not `-textmode`: such a TF2 is in insecure mode, and VAC-secured servers,
//! so all of ours, refuse it (#1593). Nor `-w`/`-h` or another video option:
//! TF2 saves the size as the player's own.
//!
//! TF2 on a server may answer an X with a question nobody sees, so Stop
//! ([`stop`], Windows) first posts `WM_CLOSE` to every top-level window of
//! TF2's process, the same as an X, and ends the process only when it is
//! still there [`CLOSE_GRACE_MS`] later.
//!
//! With Auto (#1691) titan.tf names the server, and moves TF2 on ([`auto`]).

use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, State};

use crate::error::{AppError, AppResult};
use crate::launcher::{self, Server};
use crate::state::AppState;
use crate::steam::running;

/// Low priority, so other programs go first; no intro video, sound,
/// controller, startup sound or in-game browser. All of them are Valve's own
/// launch options, and TF2 saves none of them.
pub const IDLE_OPTIONS: &str = "-low -novid -nosound -nojoy -nostartupsound -nobrowser";

/// How long an idle TF2 gets to close by itself before it is ended.
pub const CLOSE_GRACE_MS: u32 = 10_000;

/// Past this, a start Steam never turned into a running TF2 is forgotten.
/// Steam has started TF2 as late as two minutes after the click.
const START_WINDOW: Duration = Duration::from_secs(180);

/// How often [`minimize_once_open`] looks for TF2's window.
const WINDOW_EVERY: Duration = Duration::from_millis(500);

/// The launch options for idling on `address`, or an error when the address
/// is not a plain `host[:port]` (so nothing else can ride along).
pub fn idle_options(address: &str) -> AppResult<String> {
    Ok(format!("{IDLE_OPTIONS} +connect {}", launcher::validate_address(address)?))
}

/// Every live titan server that has no password can be idled on.
pub fn can_idle_on(server: &Server) -> bool {
    server.live && !server.state.as_ref().is_some_and(|state| state.locked)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum IdlePhase {
    /// Steam was asked to start it; TF2 isn't running yet.
    Starting,
    /// The TF2 running now got the server to join.
    Running,
    /// TF2 runs, but did not get the server to join: an ordinary game.
    NoServer,
    /// TF2 runs; which options it got can't be read here.
    Unknown,
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum Phase {
    /// Since when, and the server it is for.
    Starting(Instant, String),
    /// It runs, and what [`check`] found.
    Open(Got),
}

/// Whether the TF2 that runs really got the server to join.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Got {
    Server,
    NoServer,
    Unknown,
}

/// What Windows says about the TF2 that runs.
#[derive(Debug, Clone, PartialEq, Eq)]
#[cfg_attr(
    not(any(target_os = "windows", test)),
    expect(dead_code, reason = "only Windows says more than `Unknown`")
)]
enum Look {
    /// Steam says it runs, but its process isn't there yet.
    NotYet,
    /// Its options can't be read (another system, or no access).
    Unknown,
    /// The command line it was started with.
    Line(String),
}

/// Whether a TF2 started with `line` joins `address`.
fn check(line: &str, address: &str) -> Got {
    let words: Vec<&str> = line.split_whitespace().map(|word| word.trim_matches('"')).collect();
    if words.windows(2).any(|pair| pair[0].eq_ignore_ascii_case("+connect") && pair[1] == address) {
        Got::Server
    } else {
        Got::NoServer
    }
}

/// One line in the launcher's log for how a start went.
fn note(got: Got, address: &str) {
    match got {
        Got::Server => log::info!("idle mode: TF2 runs and got +connect {address}"),
        Got::NoServer => log::warn!("idle mode: TF2 runs, but did not get +connect {address}"),
        Got::Unknown => log::warn!("idle mode: TF2 runs, but its options can't be read here"),
    }
}

static PHASE: Mutex<Option<Phase>> = Mutex::new(None);

/// The next phase after a look at whether TF2 runs. `look` is only asked
/// when a start turns into a running TF2.
fn next(phase: Option<Phase>, running: bool, now: Instant, look: impl FnOnce() -> Look) -> Option<Phase> {
    match (phase?, running) {
        (Phase::Starting(at, address), true) => {
            let got = match look() {
                Look::NotYet => return Some(Phase::Starting(at, address)),
                Look::Unknown => Got::Unknown,
                Look::Line(line) => check(&line, &address),
            };
            note(got, &address);
            Some(Phase::Open(got))
        }
        (phase, true) => Some(phase),
        (Phase::Starting(at, address), false) if now.duration_since(at) < START_WINDOW => {
            Some(Phase::Starting(at, address))
        }
        _ => None,
    }
}

fn shown(phase: Option<&Phase>) -> Option<IdlePhase> {
    phase.map(|phase| match phase {
        Phase::Starting(..) => IdlePhase::Starting,
        Phase::Open(Got::Server) => IdlePhase::Running,
        Phase::Open(Got::NoServer) => IdlePhase::NoServer,
        Phase::Open(Got::Unknown) => IdlePhase::Unknown,
    })
}

fn with_phase<T>(f: impl FnOnce(&mut Option<Phase>) -> T) -> T {
    let mut phase = PHASE.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
    f(&mut phase)
}

/// What Idle mode is doing, given whether TF2 runs now (`play::tf2_state`).
pub fn observe(running: bool) -> Option<IdlePhase> {
    with_phase(|phase| {
        *phase = next(phase.take(), running, Instant::now(), look);
        shown(phase.as_ref())
    })
}

#[cfg(target_os = "windows")]
fn look() -> Look {
    win::look()
}

#[cfg(not(target_os = "windows"))]
fn look() -> Look {
    Look::Unknown
}

/// Whether Idle mode asked for the TF2 that starts or runs now: the launcher
/// stays open beside it (`unload`).
pub fn is_on() -> bool {
    with_phase(|phase| phase.is_some())
}

/// Whether the TF2 running now is Idle mode's, for its own Stop.
pub fn is_running() -> bool {
    with_phase(|phase| matches!(phase, Some(Phase::Open(_))))
}

/// Whether the idle TF2 opened without its server.
pub fn is_lost() -> bool {
    with_phase(|phase| matches!(phase, Some(Phase::Open(Got::NoServer))))
}

/// PLAY started TF2 as usual: it is not an idle client.
pub fn forget() {
    with_phase(|phase| *phase = None);
    auto::end();
}

/// Minimizes TF2's window once, as soon as it opens (Windows). The player can
/// open it from the taskbar after that. Gives up when Idle mode is over.
async fn minimize_once_open() {
    let until = Instant::now() + START_WINDOW;
    while is_on() && Instant::now() < until {
        match tokio::task::spawn_blocking(crate::play::minimize_window).await {
            Ok(false) => tokio::time::sleep(WINDOW_EVERY).await,
            Ok(true) | Err(_) => return,
        }
    }
}

/// Starts TF2 for idling on the server `server_id` names, from the live
/// list (never an address the UI sends), and remembers the pick. With
/// [`auto::PICK`] titan.tf names the server.
#[tauri::command]
pub async fn start_idle(app: AppHandle, state: State<'_, AppState>, server_id: String) -> AppResult<()> {
    if tokio::task::spawn_blocking(running::tf2_running).await? == Some(true) {
        return Err(AppError::GameRunning);
    }
    auto::end();
    let servers = launcher::fetch_servers(&state).await?;
    if server_id != auto::PICK {
        return start_on(&app, &state, &servers, &server_id, &server_id).await;
    }
    let first = auto::first(&state, &servers).await?;
    let started = start_on(&app, &state, &servers, first.server_id(), &server_id).await;
    if started.is_ok() {
        auto::follow(&app, first);
    } else {
        auto::tell_stop(&state).await;
    }
    started
}

/// Starts TF2 on `server_id`; `pick` is what the player chose.
async fn start_on(app: &AppHandle, state: &AppState, servers: &[Server], server_id: &str, pick: &str) -> AppResult<()> {
    let server = servers
        .iter()
        .find(|server| server.server_id == server_id && can_idle_on(server))
        .ok_or_else(|| AppError::invalid("That server is offline or locked now. Pick another one."))?;
    let address = server.connect_target().to_owned();
    let ask = launcher::start(&idle_options(&address)?)?;
    {
        let mut settings = state.settings.write().await;
        if settings.idle_server.as_deref() != Some(pick) {
            settings.idle_server = Some(pick.to_owned());
            settings.save(&state.settings_path).await?;
        }
    }
    log::info!("idle mode: starting TF2 for {address}");
    with_phase(|phase| *phase = Some(Phase::Starting(Instant::now(), address)));
    let opened = launcher::open(app, state, ask).await;
    if opened.is_err() {
        forget();
    } else if cfg!(target_os = "windows") {
        tauri::async_runtime::spawn(minimize_once_open());
    }
    opened
}

/// How Stop went.
#[derive(Debug, PartialEq, Eq)]
pub enum Stopped {
    /// No TF2 process was found.
    NotFound,
    /// Every TF2 process closed when asked.
    Closed,
    /// At least one ignored the close message and was ended.
    Ended,
}

/// The few things Stop does to the game, so the order can be tested.
pub trait Game {
    type Process;
    /// TF2's processes, opened only to wait for them and end them.
    fn find(&mut self) -> AppResult<Vec<Self::Process>>;
    /// Posts `WM_CLOSE` to the process's top-level windows; how many.
    fn ask_to_close(&mut self, process: &Self::Process) -> usize;
    /// Whether it exits within `ms`.
    fn exits_within(&mut self, process: &Self::Process, ms: u32) -> bool;
    fn end(&mut self, process: &Self::Process) -> AppResult<()>;
}

/// Asks first; ends a process only when it had no window to ask or ignored
/// the request for [`CLOSE_GRACE_MS`].
pub fn stop_with<G: Game>(game: &mut G) -> AppResult<Stopped> {
    let processes = game.find()?;
    if processes.is_empty() {
        return Ok(Stopped::NotFound);
    }
    let mut stopped = Stopped::Closed;
    for process in &processes {
        if game.ask_to_close(process) > 0 && game.exits_within(process, CLOSE_GRACE_MS) {
            continue;
        }
        game.end(process)?;
        stopped = Stopped::Ended;
    }
    Ok(stopped)
}

/// TF2's own executables since its 64-bit update (2024).
#[cfg(any(target_os = "windows", test))]
fn is_tf2_exe(name: &str) -> bool {
    ["tf_win64.exe", "tf.exe"].iter().any(|exe| name.eq_ignore_ascii_case(exe))
}

/// Stops the idle client (`play::stop_tf2`). Without a TF2 process to find,
/// falls back to closing the game window like PLAY's Stop.
#[cfg(target_os = "windows")]
pub fn stop() -> AppResult<()> {
    match stop_with(&mut win::WindowsGame)? {
        Stopped::NotFound => crate::play::close_window(),
        Stopped::Closed => {
            log::info!("idle mode: TF2 closed when asked");
            Ok(())
        }
        Stopped::Ended => {
            log::info!("idle mode: TF2 ignored the close message and was ended");
            Ok(())
        }
    }
}

#[cfg(not(target_os = "windows"))]
pub fn stop() -> AppResult<()> {
    crate::play::close_window()
}

pub mod auto;
#[cfg(target_os = "windows")]
mod win;

#[cfg(test)]
mod tests;
