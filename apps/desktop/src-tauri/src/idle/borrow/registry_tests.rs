//! The player's video settings come back after Idle mode (#1593), in the
//! registry keys TF2 and Steam really use, with made-up values.
//!
//! They write where a player's own TF2 keeps its settings. So a plain
//! `cargo test` ignores them, and they refuse to run anywhere but on GitHub's
//! machine (`desktop-check.yml`, job `idle-windows`).

use std::process::Command;
use std::time::SystemTime;

use tokio::task::JoinHandle;
use winreg::enums::HKEY_CURRENT_USER;
use winreg::RegKey;

use super::super::idle_options;
use super::*;
use crate::settings::Settings;

const TF2: &str = r"Software\Valve\Source\tf\Settings";
const STEAM: &str = r"Software\Valve\Steam";
/// Tells the test program to be the launcher that is killed, and where.
const KILL_IN: &str = "TITAN_TEST_KILL_IN";

const PLAYERS: Screen = Screen { width: 2560, height: 1440, windowed: 0, no_border: Some(1) };
const SMALL_WINDOW: Screen = Screen { width: 640, height: 480, windowed: 1, no_border: Some(0) };

const EVERY: Duration = Duration::from_millis(20);
const LOADS: Duration = Duration::from_millis(300);
const LIMIT: Duration = Duration::from_secs(20);

/// They share one registry.
static ALONE: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn user() -> RegKey {
    RegKey::predef(HKEY_CURRENT_USER)
}

/// What TF2 does when it starts with a size, or the player picks one.
fn tf2_saves(screen: Screen) {
    let (key, _) = user().create_subkey(TF2).expect("TF2's key");
    for (name, value) in [
        ("ScreenWidth", Some(screen.width)),
        ("ScreenHeight", Some(screen.height)),
        ("ScreenWindowed", Some(screen.windowed)),
        ("ScreenNoBorder", screen.no_border),
    ] {
        if let Some(value) = value {
            key.set_value(name, &value).expect(name);
        }
    }
}

/// Every value in TF2's key, `None` without the key.
fn stands() -> Option<Vec<String>> {
    let key = user().open_subkey(TF2).ok()?;
    let mut all: Vec<String> = key
        .enum_values()
        .map(|value| value.expect("value"))
        .map(|(name, value)| format!("{name}={value:?}"))
        .collect();
    all.sort();
    Some(all)
}

fn steam_says(tf2_runs: bool) {
    let set = |at: String, name: &str, value: u32| {
        let (key, _) = user().create_subkey(at).expect("Steam's key");
        key.set_value(name, &value).expect(name);
    };
    set(STEAM.to_owned(), "RunningAppID", if tf2_runs { 440 } else { 0 });
    set(format!(r"{STEAM}\Apps\440"), "Running", u32::from(tf2_runs));
    set(format!(r"{STEAM}\ActiveProcess"), "pid", 1234);
    assert_eq!(running::tf2_running(), Some(tf2_runs));
}

/// A player with settings of their own, one of them not Idle mode's business.
async fn a_player() -> tokio::sync::MutexGuard<'static, ()> {
    assert_eq!(
        std::env::var("GITHUB_ACTIONS").as_deref(),
        Ok("true"),
        "this would change TF2's settings of the person at this computer"
    );
    let alone = ALONE.lock().await;
    let _ = user().delete_subkey_all(TF2);
    tf2_saves(PLAYERS);
    user().create_subkey(TF2).expect("TF2's key").0.set_value("mat_vsync", &1u32).expect("vsync");
    steam_says(false);
    alone
}

fn launcher(dir: &Path) -> AppState {
    AppState::new(Settings::default(), dir.join("settings.json")).expect("launcher")
}

/// Idle mode starts TF2, which saves the size it was started with.
async fn idle_starts_tf2(state: &AppState) -> Lent {
    let lent = before_start(state).await;
    let options = idle_options("203.0.113.10:27015", lent).expect("options");
    assert_eq!(options.contains(SMALL), lent.screen, "{options}");
    if lent.screen {
        tf2_saves(SMALL_WINDOW);
    }
    lent
}

/// The launcher's own watch, on a faster clock.
fn looks_after(state: &AppState) -> JoinHandle<()> {
    let ticket = NEWEST.fetch_add(1, Ordering::SeqCst) + 1;
    tokio::spawn(give_back(path(state), ticket, EVERY, LOADS))
}

async fn until(what: &str, is: impl Fn() -> bool) {
    let start = Instant::now();
    while !is() {
        assert!(start.elapsed() < LIMIT, "waited too long: {what}");
        tokio::time::sleep(EVERY).await;
    }
}

async fn ends(watch: JoinHandle<()>, state: &AppState) {
    tokio::time::timeout(LIMIT, watch).await.expect("the watch ends").expect("no panic");
    assert!(!path(state).exists(), "nothing is borrowed any more");
}

/// Not a test of its own: the launcher that
/// [`killed_while_idling`] starts and kills.
#[tokio::test]
#[ignore = "started by the tests below"]
async fn the_launcher_that_is_killed() {
    let Some(dir) = std::env::var_os(KILL_IN).map(PathBuf::from) else { return };
    let state = launcher(&dir);
    assert!(idle_starts_tf2(&state).await.screen);
    let ticket = NEWEST.fetch_add(1, Ordering::SeqCst) + 1;
    tokio::spawn(give_back(path(&state), ticket, LOOK_EVERY, LOADED));
    fs::write(dir.join("idling"), "").expect("sign");
    tokio::time::sleep(LIMIT * 3).await;
}

/// Another process idles and is ended by Windows, so nothing of it can tidy
/// up. TF2 is still open.
async fn killed_while_idling(dir: &Path) {
    steam_says(true);
    let module = module_path!().split_once("::").expect("crate").1;
    let mut launcher = Command::new(std::env::current_exe().expect("this program"))
        .args(["--exact", "--ignored", &format!("{module}::the_launcher_that_is_killed")])
        .env(KILL_IN, dir)
        .spawn()
        .expect("a launcher");
    until("the launcher idles", || dir.join("idling").exists()).await;
    launcher.kill().expect("killed");
    assert!(!launcher.wait().expect("gone").success());
    assert_eq!(screen::read(), Some(SMALL_WINDOW), "nobody put them back");
}

#[tokio::test]
#[ignore = "changes TF2's settings in the registry"]
async fn they_are_back_once_tf2_has_loaded_and_after_it_closed() {
    let _alone = a_player().await;
    let before = stands();
    let dir = tempfile::tempdir().expect("dir");
    let state = launcher(dir.path());
    assert!(idle_starts_tf2(&state).await.screen);
    assert_ne!(stands(), before);
    steam_says(true);
    let watch = looks_after(&state);
    until("back while TF2 runs", || stands() == before).await;
    // On its way out TF2 saves its window once more.
    tf2_saves(SMALL_WINDOW);
    steam_says(false);
    ends(watch, &state).await;
    assert_eq!(stands(), before);
}

#[tokio::test]
#[ignore = "changes TF2's settings in the registry"]
async fn a_crash_on_the_way_out_changes_nothing() {
    let _alone = a_player().await;
    let before = stands();
    let dir = tempfile::tempdir().expect("dir");
    let state = launcher(dir.path());
    assert!(idle_starts_tf2(&state).await.screen);
    steam_says(true);
    let watch = looks_after(&state);
    until("back while TF2 runs", || stands() == before).await;
    // It saves its window, then crashes, and Steam goes on saying it runs.
    tf2_saves(SMALL_WINDOW);
    until("back after the crash", || stands() == before).await;
    assert!(path(&state).exists(), "kept until Steam says it closed");
    steam_says(false);
    ends(watch, &state).await;
    assert_eq!(stands(), before);
}

#[tokio::test]
#[ignore = "changes TF2's settings in the registry"]
async fn play_puts_them_back_after_the_launcher_closed_first_and_tf2_crashed() {
    let _alone = a_player().await;
    let before = stands();
    let dir = tempfile::tempdir().expect("dir");
    let state = launcher(dir.path());
    assert!(idle_starts_tf2(&state).await.screen);
    steam_says(true);
    // What `quit` does.
    settle(&path(&state), true, false);
    assert_eq!(stands(), before, "back when the launcher closes");
    assert!(path(&state).exists(), "TF2 is still open");
    drop(state);
    // Nobody looks when TF2 saves its window and crashes, and Steam goes on
    // saying it runs. Then PLAY, before the new launcher had a look.
    tf2_saves(SMALL_WINDOW);
    let state = launcher(dir.path());
    assert_eq!(running::tf2_running(), Some(true));
    before_play(&state, running::tf2_running()).await;
    assert_eq!(stands(), before, "TF2 starts at the player's size");
}

#[tokio::test]
#[ignore = "changes TF2's settings in the registry"]
async fn a_launcher_started_after_a_kill_puts_them_back_with_tf2_open() {
    let _alone = a_player().await;
    let before = stands();
    let dir = tempfile::tempdir().expect("dir");
    killed_while_idling(dir.path()).await;
    let state = launcher(dir.path());
    let watch = looks_after(&state);
    until("back while TF2 runs", || stands() == before).await;
    steam_says(false);
    ends(watch, &state).await;
    assert_eq!(stands(), before);
}

#[tokio::test]
#[ignore = "changes TF2's settings in the registry"]
async fn a_launcher_started_after_a_pc_restart_puts_them_back() {
    let _alone = a_player().await;
    let before = stands();
    let dir = tempfile::tempdir().expect("dir");
    killed_while_idling(dir.path()).await;
    steam_says(false);
    let state = launcher(dir.path());
    let watch = looks_after(&state);
    until("back without TF2", || stands() == before).await;
    // Steam may still start it, so the note stays for that long.
    assert!(path(&state).exists());
    let long_ago = SystemTime::now() - START_WINDOW * 2;
    let note = fs::File::options().write(true).open(path(&state)).expect("note");
    note.set_modified(long_ago).expect("older");
    ends(watch, &state).await;
    assert_eq!(stands(), before);
}

#[tokio::test]
#[ignore = "changes TF2's settings in the registry"]
async fn play_puts_them_back_first_and_keeps_what_the_player_picks_then() {
    let _alone = a_player().await;
    let before = stands();
    let dir = tempfile::tempdir().expect("dir");
    killed_while_idling(dir.path()).await;
    steam_says(false);
    // PLAY, before the new launcher had a look.
    let state = launcher(dir.path());
    before_play(&state, running::tf2_running()).await;
    assert_eq!(stands(), before, "TF2 starts at the player's size");
    steam_says(true);
    let watch = looks_after(&state);
    tokio::time::sleep(LOADS * 2).await;
    let picked = Screen { width: 1920, height: 1080, windowed: 1, no_border: Some(0) };
    tf2_saves(picked);
    steam_says(false);
    ends(watch, &state).await;
    assert_eq!(screen::read(), Some(picked));
}

#[tokio::test]
#[ignore = "changes TF2's settings in the registry"]
async fn a_second_idle_start_never_takes_the_small_window_for_the_players() {
    let _alone = a_player().await;
    let before = stands();
    let dir = tempfile::tempdir().expect("dir");
    killed_while_idling(dir.path()).await;
    let state = launcher(dir.path());
    for _ in 0..2 {
        assert!(idle_starts_tf2(&state).await.screen);
        assert_eq!(screen::read(), Some(SMALL_WINDOW));
        assert_eq!(load(&path(&state)).expect("note").screen, Some(PLAYERS));
    }
    let watch = looks_after(&state);
    until("back while TF2 runs", || stands() == before).await;
    steam_says(false);
    ends(watch, &state).await;
    assert_eq!(stands(), before);
}

#[tokio::test]
#[ignore = "changes TF2's settings in the registry"]
async fn values_that_cannot_be_read_stay_as_they_are() {
    let _alone = a_player().await;
    let tf2 = || user().create_subkey(TF2).expect("TF2's key").0;
    let damages: [(&str, &dyn Fn()); 5] = [
        ("TF2 never ran", &|| user().delete_subkey_all(TF2).expect("no key")),
        ("no height", &|| tf2().delete_value("ScreenHeight").expect("no height")),
        ("no window mode", &|| tf2().delete_value("ScreenWindowed").expect("no mode")),
        ("a text", &|| tf2().set_value("ScreenWidth", &"wide").expect("a text")),
        ("no size", &|| tf2().set_value("ScreenWidth", &0u32).expect("a zero")),
    ];
    for (name, damage) in damages {
        tf2_saves(PLAYERS);
        damage();
        let before = stands();
        let dir = tempfile::tempdir().expect("dir");
        let state = launcher(dir.path());
        assert!(!idle_starts_tf2(&state).await.screen, "{name}: TF2 starts at its own size");
        steam_says(true);
        let watch = looks_after(&state);
        tokio::time::sleep(LOADS * 2).await;
        steam_says(false);
        ends(watch, &state).await;
        before_play(&state, running::tf2_running()).await;
        assert_eq!(stands(), before, "{name}");
    }
}

#[tokio::test]
#[ignore = "changes TF2's settings in the registry"]
async fn a_put_back_that_was_cut_off_is_finished() {
    let _alone = a_player().await;
    let before = stands();
    let dir = tempfile::tempdir().expect("dir");
    let state = launcher(dir.path());
    assert!(idle_starts_tf2(&state).await.screen);
    // All but the width, which goes back last.
    tf2_saves(Screen { width: SMALL_WINDOW.width, ..PLAYERS });
    before_play(&state, running::tf2_running()).await;
    assert_eq!(stands(), before);
}
