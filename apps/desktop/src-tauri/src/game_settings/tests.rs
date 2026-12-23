use std::collections::HashSet;
use std::path::Path;

use super::file::Mark;
use super::*;

const CLOSED: Option<bool> = Some(false);
const OPEN: Option<bool> = Some(true);

fn tf2(dir: &Path) -> Tf2Install {
    let tf_dir = dir.join("tf");
    std::fs::create_dir_all(tf_dir.join("cfg")).unwrap();
    std::fs::create_dir_all(tf_dir.join("custom")).unwrap();
    Tf2Install {
        game_dir: dir.to_path_buf(),
        custom_dir: tf_dir.join("custom"),
        tf_dir,
        patch_version: None,
        source: "manual",
    }
}

fn save(tf2: &Tf2Install, name: &str, text: &str) {
    std::fs::write(tf2.tf_dir.join("cfg").join(name), text).unwrap();
}

fn written(tf2: &Tf2Install) -> String {
    std::fs::read_to_string(file::path(tf2)).unwrap_or_default()
}

fn set(tf2: &Tf2Install, running: Option<bool>, id: &str, value: &str) -> GameSetting {
    let setting = table::find(id).unwrap();
    let change = Change::Set(setting, setting.values(value).unwrap());
    one(apply(tf2, running, change).unwrap(), id)
}

fn reset(tf2: &Tf2Install, running: Option<bool>, id: &str) -> GameSetting {
    one(
        apply(tf2, running, Change::Reset(table::find(id))).unwrap(),
        id,
    )
}

fn look(tf2: &Tf2Install, id: &str) -> GameSetting {
    one(apply(tf2, CLOSED, Change::Look).unwrap(), id)
}

fn one(all: Vec<GameSetting>, id: &str) -> GameSetting {
    all.into_iter().find(|s| s.id == id).unwrap()
}

#[test]
fn undo_puts_the_players_own_value_back_once() {
    let dir = tempfile::tempdir().unwrap();
    let tf2 = tf2(dir.path());
    save(&tf2, "config.cfg", "viewmodel_fov \"70\"\n");

    let picked = set(&tf2, CLOSED, "weaponFov", "85");
    assert_eq!(picked.value.as_deref(), Some("85"));
    assert_eq!(picked.before.as_deref(), Some("70"));
    assert!(picked.changed);
    assert!(written(&tf2).contains("// was \"70\"\nviewmodel_fov \"85\"\n"));

    // TF2 ran it, and saved it when it closed.
    assert!(before_start(&tf2, CLOSED).unwrap());
    save(&tf2, "config.cfg", "viewmodel_fov \"85\"\n");

    let undone = reset(&tf2, CLOSED, "weaponFov");
    assert_eq!(undone.value.as_deref(), Some("70"));
    assert!(!undone.changed);
    assert!(written(&tf2).contains("// put back, after \"85\"\nviewmodel_fov \"70\"\n"));

    // The next start takes the old value over, and the file goes.
    assert!(before_start(&tf2, CLOSED).unwrap());
    assert!(written(&tf2).contains("// put back at the last start, after \"85\"\n"));
    save(&tf2, "config.cfg", "viewmodel_fov \"70\"\n");
    assert!(!before_start(&tf2, CLOSED).unwrap());
    assert!(!file::path(&tf2).exists());
}

#[test]
fn undo_before_any_play_leaves_nothing_behind() {
    let dir = tempfile::tempdir().unwrap();
    let tf2 = tf2(dir.path());
    set(&tf2, CLOSED, "weaponFov", "85");
    assert_eq!(
        reset(&tf2, CLOSED, "weaponFov").value.as_deref(),
        Some("54")
    );
    assert!(!file::path(&tf2).exists());
}

#[test]
fn an_undo_while_tf2_is_open_waits_for_it_to_close() {
    let dir = tempfile::tempdir().unwrap();
    let tf2 = tf2(dir.path());
    set(&tf2, CLOSED, "weaponFov", "85");
    // `config.cfg` still has the old value, but TF2 saves its own on closing.
    reset(&tf2, OPEN, "weaponFov");
    assert!(written(&tf2).contains("// put back, after \"85\"\nviewmodel_fov \"54\"\n"));
    assert!(!before_start(&tf2, OPEN).unwrap());
}

#[test]
fn what_the_player_changed_in_tf2_after_an_undo_stays() {
    let dir = tempfile::tempdir().unwrap();
    let tf2 = tf2(dir.path());
    set(&tf2, CLOSED, "weaponFov", "85");
    save(&tf2, "config.cfg", "viewmodel_fov 85\n");
    reset(&tf2, CLOSED, "weaponFov");
    assert!(before_start(&tf2, CLOSED).unwrap());
    save(&tf2, "config.cfg", "viewmodel_fov 60\n");
    assert_eq!(look(&tf2, "weaponFov").value.as_deref(), Some("60"));
    assert!(!file::path(&tf2).exists());
}

#[test]
fn a_new_pick_keeps_what_was_there_at_first() {
    let dir = tempfile::tempdir().unwrap();
    let tf2 = tf2(dir.path());
    save(&tf2, "config.cfg", "viewmodel_fov 70\n");
    set(&tf2, CLOSED, "weaponFov", "80");
    save(&tf2, "config.cfg", "viewmodel_fov 80\n");
    assert_eq!(
        set(&tf2, CLOSED, "weaponFov", "85").before.as_deref(),
        Some("70")
    );
    // Picking the old value by hand is an undo.
    let back = set(&tf2, CLOSED, "weaponFov", "70");
    assert_eq!(back.value.as_deref(), Some("70"));
    assert!(!back.changed);
}

#[test]
fn reset_without_a_setting_puts_all_back() {
    let dir = tempfile::tempdir().unwrap();
    let tf2 = tf2(dir.path());
    set(&tf2, CLOSED, "showFps", "on");
    set(&tf2, CLOSED, "graphics", "fastest");
    let all = apply(&tf2, CLOSED, Change::Reset(None)).unwrap();
    assert!(all.iter().all(|s| !s.changed));
    assert!(!file::path(&tf2).exists());
}

#[test]
fn says_when_the_autoexec_sets_the_same_and_leaves_it_alone() {
    let dir = tempfile::tempdir().unwrap();
    let tf2 = tf2(dir.path());
    let own = "// my binds\nbind q lastinv; FPS_MAX 300 // smooth\ncl_crosshair_file \"\"\n";
    save(&tf2, "autoexec.cfg", own);

    let limit = look(&tf2, "frameLimit");
    assert_eq!(limit.value.as_deref(), Some("fps300"));
    assert!(limit.in_autoexec && limit.play_only);
    assert_eq!(look(&tf2, "crosshair").value.as_deref(), Some("weapon"));
    assert!(look(&tf2, "crosshair").in_autoexec);
    assert!(!look(&tf2, "fov").in_autoexec);

    assert_eq!(
        set(&tf2, CLOSED, "frameLimit", "fps144").value.as_deref(),
        Some("fps144")
    );
    assert_eq!(
        std::fs::read_to_string(tf2.tf_dir.join("cfg/autoexec.cfg")).unwrap(),
        own
    );
}

#[test]
fn an_autoexec_inside_a_mod_counts_too() {
    let dir = tempfile::tempdir().unwrap();
    let tf2 = tf2(dir.path());
    let cfg = tf2.custom_dir.join("my-config/cfg");
    std::fs::create_dir_all(&cfg).unwrap();
    std::fs::write(cfg.join("autoexec.cfg"), "cl_showfps 1").unwrap();
    let shown = look(&tf2, "showFps");
    assert!(shown.in_autoexec);
    assert_eq!(shown.value.as_deref(), Some("on"));
}

#[test]
fn values_of_the_players_own_are_no_option() {
    let dir = tempfile::tempdir().unwrap();
    let tf2 = tf2(dir.path());
    save(&tf2, "config.cfg", "cl_crosshair_red 12\n");
    assert_eq!(look(&tf2, "crosshairColour").value, None);
    let picked = set(&tf2, CLOSED, "crosshairColour", "green");
    assert_eq!(picked.value.as_deref(), Some("green"));
    assert_eq!(picked.before, None);
    let undone = reset(&tf2, CLOSED, "crosshairColour");
    assert_eq!(undone.value, None);
}

#[test]
fn long_launch_options_leave_the_file_out() {
    assert_eq!(with_exec("").as_deref(), Some("+exec titan-launcher"));
    assert_eq!(
        with_exec(" -novid ").as_deref(),
        Some("-novid +exec titan-launcher")
    );
    let room = MAX_LAUNCH_OPTIONS - ROOM_TO_JOIN - " +exec titan-launcher".len();
    assert!(with_exec(&"x".repeat(room)).is_some());
    assert_eq!(with_exec(&"x".repeat(room + 1)), None);
}

#[test]
fn a_damaged_file_loses_its_bad_lines_and_runs_nothing_else() {
    let good = "// was \"54\"\nviewmodel_fov \"85\"\n";
    let bad = format!(
        "\u{fffd}\u{0}garbage\nviewmodel_fov 1\n// was\nfov_desired \"80\"\n// was \"1\"\nquit\n\
         // was \"0\"\nsv_cheats \"1\"\n// was \"0\"\ncl_showfps \"1\"; quit\n{good}// was \"1"
    );
    let read = Managed::parse(&bad);
    let clean = read.text();
    assert!(clean.ends_with(good), "{clean}");
    assert_eq!(clean.matches("// was").count(), 1);
    assert_eq!(Managed::parse(&clean), read);
    assert!(Managed::parse("").is_empty());

    // Not text at all: as if it weren't there.
    let dir = tempfile::tempdir().unwrap();
    let tf2 = tf2(dir.path());
    std::fs::write(file::path(&tf2), [0xff, 0x00, 0xfe, 0x22]).unwrap();
    assert!(!look(&tf2, "weaponFov").changed);
    assert!(!before_start(&tf2, CLOSED).unwrap());
}

#[test]
fn a_quote_in_a_value_never_ends_it() {
    let mark = Mark::Undo {
        from: vec!["a\";quit;\"".into()],
        started: false,
    };
    let mut file = Managed::parse("// was \"0\"\ncl_showfps \"1\"\n");
    let line = file::Line {
        value: "1\"\nquit\n\"".into(),
        mark,
    };
    file.lines.insert("cl_showfps", line);
    let text = file.text();
    assert!(
        text.ends_with("// put back, after \"a;quit;\"\ncl_showfps \"1quit\"\n"),
        "{text}"
    );
}

#[test]
fn console_lines_split_as_tf2_does() {
    let split = cfg::commands("bind \"q\" \"say a; b // c\"; fps_max 0;; // bye; quit");
    assert_eq!(
        split,
        [vec!["bind", "q", "say a; b // c"], vec!["fps_max", "0"]]
    );
}

#[test]
fn every_value_in_the_table_is_valid() {
    let mut ids = HashSet::new();
    let mut names = HashSet::new();
    for setting in SETTINGS {
        let id = setting.id;
        assert!(ids.insert(id), "{id} twice");
        for cvar in setting.cvars {
            assert!(names.insert(cvar.name), "{} is in two settings", cvar.name);
            assert_eq!(cvar.name, cvar.name.to_ascii_lowercase());
        }
        let defaults: Vec<&str> = setting.cvars.iter().map(|c| c.default).collect();
        let normal = setting
            .shown(&defaults)
            .unwrap_or_else(|| panic!("{id}: the default is no option"));
        let options: Vec<String> = match &setting.kind {
            Kind::Switch { on, off } => {
                assert_ne!(on, off);
                assert_eq!(setting.cvars.len(), 1, "{id}");
                vec!["on".into(), "off".into()]
            }
            Kind::Slider { min, max, step } => {
                assert!(min < max && *step > 0.0, "{id}");
                assert_eq!(setting.cvars.len(), 1, "{id}");
                assert_eq!(setting.values(&(max + 1.0).to_string()), None);
                assert_eq!(setting.values("NaN"), None);
                vec![min.to_string(), max.to_string(), (min + step).to_string()]
            }
            Kind::Choice(choices) => choices.iter().map(|c| c.id.to_owned()).collect(),
        };
        for option in options.iter().chain([&normal]) {
            let values = setting
                .values(option)
                .unwrap_or_else(|| panic!("{id} can't be {option}"));
            assert_eq!(values.len(), setting.cvars.len(), "{id}: {option}");
            assert!(
                values.iter().all(|v| !v.contains(['"', ';', '\n'])),
                "{id}: {option}"
            );
            let values: Vec<&str> = values.iter().map(String::as_str).collect();
            assert_eq!(setting.shown(&values).as_ref(), Some(option), "{id}");
        }
        assert_eq!(setting.values("nonsense"), None, "{id}");
    }
}
