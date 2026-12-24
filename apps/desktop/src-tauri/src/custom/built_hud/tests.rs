//! HUDs of the builder against a local titan.tf and a TF2 folder on disk.

use std::io::{Cursor, Write};
use std::sync::atomic::{AtomicUsize, Ordering};

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use zip::write::SimpleFileOptions;

use super::design::{Font, FONTS_FILE, LAYOUT_FILE};
use super::*;
use crate::settings::Settings;

const LAYOUT: &str = r#"{"name":"Night shift","version":1}"#;

fn closed() -> Option<bool> {
    Some(false)
}

fn open() -> Option<bool> {
    Some(true)
}

fn design() -> Design {
    Design {
        layout: LAYOUT.to_owned(),
        fonts: Vec::new(),
    }
}

fn font(id: &str) -> Font {
    Font {
        id: id.to_owned(),
        name: "My \"font\"\r\n.ttf".to_owned(),
        data: "AAECAw==".to_owned(),
    }
}

fn zip_of(files: &[&str]) -> Vec<u8> {
    let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
    for file in files {
        zip.start_file(*file, SimpleFileOptions::default()).expect("start");
        zip.write_all(b"new").expect("write");
    }
    zip.finish().expect("finish").into_inner()
}

fn hud_zip() -> Vec<u8> {
    zip_of(&[
        "night-shift-hud/info.vdf",
        "night-shift-hud/resource/ClientScheme.res",
        "night-shift-hud/scripts/hudlayout.res",
    ])
}

fn ready() -> Arc<Ready> {
    Arc::new(Ready {
        design: design(),
        zip: hud_zip(),
    })
}

/// A player's TF2 folder and launcher.
struct Player {
    dir: tempfile::TempDir,
    state: AppState,
}

impl Player {
    fn new(files: &[&str]) -> Self {
        Self::with_site(files, Settings::default().site_url)
    }

    fn with_site(files: &[&str], site_url: String) -> Self {
        let dir = tempfile::tempdir().expect("tempdir");
        let settings = Settings {
            tf2_path: Some(dir.path().to_path_buf()),
            site_url,
            ..Settings::default()
        };
        let state = AppState::new(settings, dir.path().join("settings.json")).expect("state");
        let player = Self { dir, state };
        player.write("gameinfo.txt", b"\"GameInfo\"\n{\n}\n");
        std::fs::create_dir_all(player.tf("custom")).expect("mkdir");
        for file in files {
            player.write(file, file.as_bytes());
        }
        player
    }

    fn tf(&self, path: &str) -> PathBuf {
        self.dir.path().join("tf").join(path)
    }

    fn write(&self, path: &str, data: &[u8]) {
        let path = self.tf(path);
        std::fs::create_dir_all(path.parent().expect("parent")).expect("mkdir");
        std::fs::write(path, data).expect("write");
    }

    /// Every file under `tf` and what is in it.
    fn files(&self) -> Vec<(String, Vec<u8>)> {
        let mut files: Vec<_> = walkdir::WalkDir::new(self.tf(""))
            .into_iter()
            .filter_map(Result::ok)
            .filter(|e| e.file_type().is_file())
            .map(|e| {
                let rel = e.path().strip_prefix(self.tf("")).expect("inside");
                let data = std::fs::read(e.path()).expect("read");
                (rel.to_string_lossy().replace('\\', "/"), data)
            })
            .collect();
        files.sort();
        files
    }

    /// The HUDs as the page lists them: name, whether it is in use, and what
    /// the player called it.
    async fn huds(&self) -> Vec<(String, bool, Option<String>)> {
        let tf2 = self.state.tf2().await.expect("tf2");
        let huds = huds::listed(tf2).await.expect("list");
        huds.into_iter().map(|h| (h.name, h.enabled, h.made)).collect()
    }
}

/// A local titan.tf that sends `answer` for every request, and keeps the
/// requests it got.
struct Site {
    url: String,
    asked: Arc<AtomicUsize>,
    requests: Arc<Mutex<Vec<String>>>,
}

impl Site {
    async fn start(answer: Vec<u8>) -> Self {
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.expect("bind");
        let url = format!("http://{}", listener.local_addr().expect("address"));
        let site = Self {
            url,
            asked: Arc::default(),
            requests: Arc::default(),
        };
        let (asked, requests) = (Arc::clone(&site.asked), Arc::clone(&site.requests));
        tokio::spawn(async move {
            while let Ok((mut socket, _)) = listener.accept().await {
                asked.fetch_add(1, Ordering::SeqCst);
                let mut request = Vec::new();
                let mut part = [0u8; 4096];
                while !is_whole(&request) {
                    match socket.read(&mut part).await {
                        Ok(read) if read > 0 => request.extend_from_slice(&part[..read]),
                        _ => break,
                    }
                }
                let request = String::from_utf8_lossy(&request).into_owned();
                requests.lock().expect("lock").push(request);
                let head = format!("HTTP/1.1 200 OK\r\ncontent-length: {}\r\nconnection: close\r\n\r\n", answer.len());
                let _ = socket.write_all(head.as_bytes()).await;
                let _ = socket.write_all(&answer).await;
            }
        });
        site
    }

    fn asked(&self) -> usize {
        self.asked.load(Ordering::SeqCst)
    }
}

fn is_whole(request: &[u8]) -> bool {
    let text = String::from_utf8_lossy(request);
    let Some((head, _)) = text.split_once("\r\n\r\n") else {
        return false;
    };
    let length = head
        .lines()
        .filter_map(|line| line.split_once(':'))
        .find(|(name, _)| name.eq_ignore_ascii_case("content-length"))
        .and_then(|(_, value)| value.trim().parse::<usize>().ok())
        .unwrap_or(0);
    request.len() >= head.len() + 4 + length
}

#[tokio::test]
async fn installs_in_a_folder_of_its_own_and_parks_the_hud_in_use() {
    let player = Player::new(&[
        "custom/toonhud/resource/clientscheme.res",
        "custom/hits/sound/ui/hitsound.wav",
        "custom_disabled/rayshud/scripts/hudlayout.res",
    ]);
    let before = player.files();
    let done = install(&player.state, ready(), closed).await.expect("install");
    assert_eq!(
        done,
        Installed {
            folder: "night-shift-hud".to_owned(),
            parked: vec!["toonhud".to_owned()],
        }
    );
    assert_eq!(
        player.huds().await,
        [
            ("night-shift-hud".to_owned(), true, Some("Night shift".to_owned())),
            ("rayshud".to_owned(), false, None),
            ("toonhud".to_owned(), false, None),
        ]
    );
    let layout = std::fs::read_to_string(player.tf("custom/night-shift-hud").join(LAYOUT_FILE));
    assert_eq!(layout.expect("note"), LAYOUT);
    assert!(!player.tf("custom/night-shift-hud").join(FONTS_FILE).exists());

    // Back to the one that was in use; the new one is parked, not gone.
    let parked = huds::switch(&player.state, "toonhud".into(), false, closed).await.expect("back");
    assert_eq!(parked, ["night-shift-hud"]);
    assert!(player.tf("custom_disabled/night-shift-hud/scripts/hudlayout.res").exists());

    // Uninstalled, the folders are as they were.
    crate::custom::delete(&player.state, "night-shift-hud".into(), false, closed).await.expect("delete");
    assert_eq!(player.files(), before);
}

#[tokio::test]
async fn nothing_changes_while_tf2_runs() {
    let player = Player::new(&["custom/toonhud/resource/clientscheme.res"]);
    let before = player.files();
    let refused = install(&player.state, ready(), open).await;
    assert!(matches!(refused, Err(AppError::GameRunning)));
    assert_eq!(player.files(), before);
}

#[tokio::test]
async fn an_older_one_with_the_same_name_is_parked_too() {
    let player = Player::new(&["custom_disabled/night-shift-hud/scripts/hudlayout.res"]);
    player.write("custom/night-shift-hud/scripts/hudlayout.res", b"older");
    let done = install(&player.state, ready(), closed).await.expect("install");
    assert_eq!(done.folder, "night-shift-hud");
    assert_eq!(done.parked, ["night-shift-hud"]);
    let read = |path: &str| std::fs::read(player.tf(path)).expect("read");
    assert_eq!(read("custom/night-shift-hud/scripts/hudlayout.res"), b"new");
    assert_eq!(read("custom_disabled/2 night-shift-hud/scripts/hudlayout.res"), b"older");
    assert_eq!(player.huds().await.len(), 3);
}

#[tokio::test]
async fn a_folder_that_is_something_else_is_left_alone() {
    let player = Player::new(&["custom/toonhud/scripts/hudlayout.res"]);
    player.write("custom/night-shift-hud/readme.txt", b"mine");
    let done = install(&player.state, ready(), closed).await.expect("install");
    assert_eq!(done.folder, "night-shift-hud-2");
    assert_eq!(std::fs::read(player.tf("custom/night-shift-hud/readme.txt")).expect("read"), b"mine");
    assert!(player.tf("custom/night-shift-hud-2/info.vdf").exists());
}

#[tokio::test]
async fn never_takes_the_name_of_a_titan_pack() {
    let player = Player::new(&[]);
    let tf2 = player.state.tf2().await.expect("tf2");
    assert_eq!(free_folder(&tf2, "titan-hud", &[]).expect("free"), "my-titan-hud");
    assert_eq!(free_folder(&tf2, "comp-hud", &[]).expect("free"), "comp-hud");
}

#[tokio::test]
async fn a_hud_is_built_once_and_stays_ready() {
    let site = Site::start(hud_zip()).await;
    let player = Player::with_site(&[], site.url.clone());
    let slot = Slot::default();
    let first = build(&player.state, &slot, design()).await.expect("build");
    let again = build(&player.state, &slot, design()).await.expect("ready");
    assert!(Arc::ptr_eq(&first, &again));
    assert_eq!(site.asked(), 1);

    let mut changed = design();
    changed.fonts.push(font("mine"));
    build(&player.state, &slot, changed).await.expect("build");
    let requests = site.requests.lock().expect("lock").clone();
    assert_eq!(requests.len(), 2);
    assert!(requests[0].starts_with("POST /api/hud/compile "));
    assert!(requests[0].contains(auth::DEEP_LINK_ORIGIN));
    assert!(requests[0].ends_with(LAYOUT));
    assert!(requests[1].contains("name=\"layout\"\r\n\r\n{"));
    assert!(requests[1].contains("name=\"font:mine\"; filename=\"My _font___.ttf\"\r\n"));
    assert!(requests[1].contains("\r\n\r\n\u{0}\u{1}\u{2}\u{3}\r\n--titan-"));
}

#[tokio::test]
async fn an_answer_that_is_no_hud_is_not_kept() {
    let site = Site::start(b"<!doctype html>".to_vec()).await;
    let player = Player::with_site(&[], site.url.clone());
    let slot = Slot::default();
    assert!(build(&player.state, &slot, design()).await.is_err());
    assert!(slot.get(&design()).is_none());
}

#[test]
fn only_one_whole_hud_is_unpacked() {
    let hud = "a-hud/scripts/hudlayout.res";
    assert_eq!(Unpacked::read(&zip_of(&[hud])).expect("hud").folder, "a-hud");
    let refused: [&[&str]; 13] = [
        &[],
        &["a-hud/readme.txt"],
        &[hud, "b-hud/readme.txt"],
        &[hud, "readme.txt"],
        &[hud, "a-hud/../../autoexec.cfg"],
        &[hud, "a-hud/..\\autoexec.cfg"],
        &[hud, "a-hud//x.res"],
        &[hud, "a-hud/.titan-hud.json"],
        &[hud, "a-hud/con.res"],
        &[hud, "a-hud/Scripts/HudLayout.res"],
        &["../scripts/hudlayout.res"],
        &["A HUD/scripts/hudlayout.res"],
        &["/a-hud/scripts/hudlayout.res"],
    ];
    for files in refused {
        assert!(Unpacked::read(&zip_of(files)).is_err(), "{files:?}");
    }
    assert!(Unpacked::read(b"no zip").is_err());
}

#[test]
fn a_design_comes_back_out_of_its_folder() {
    let dir = tempfile::tempdir().expect("tempdir");
    let folder = dir.path().join("night-shift-hud");
    std::fs::create_dir(&folder).expect("mkdir");
    assert!(read(dir.path(), "night-shift-hud").is_err());
    let mut made = design();
    made.fonts.push(font("mine"));
    made.write(&folder).expect("write");
    assert_eq!(read(dir.path(), "night-shift-hud").expect("read"), made);
    assert!(read(dir.path(), "../night-shift-hud").is_err());

    // The builder asks for a font again when its file can't be read.
    std::fs::write(folder.join(FONTS_FILE), "{").expect("write");
    assert_eq!(read(dir.path(), "night-shift-hud").expect("read"), design());
}

#[test]
fn a_design_that_cannot_be_built_is_not_sent() {
    let with = |layout: &str, fonts: Vec<Font>| Design {
        layout: layout.to_owned(),
        fonts,
    };
    assert!(design().request().is_ok());
    for layout in ["", "[]", "{}", r#"{"name":" "}"#] {
        assert!(with(layout, Vec::new()).request().is_err(), "{layout}");
    }
    let mut odd = font("mine");
    odd.data = "not base64".to_owned();
    for fonts in [
        vec![font("a\"b")],
        vec![font("")],
        vec![odd],
        ["a", "b", "c", "d", "e"].map(font).to_vec(),
    ] {
        assert!(with(LAYOUT, fonts).request().is_err());
    }
}

#[tokio::test]
async fn saves_the_layout_and_a_zip_without_the_notes() {
    let player = Player::new(&[]);
    let dest = player.dir.path().join("night-shift.titan-hud.json");
    save_hud_layout(dest.clone(), LAYOUT.to_owned()).await.expect("save");
    assert_eq!(std::fs::read_to_string(&dest).expect("read"), LAYOUT);
    assert!(save_hud_layout(player.dir.path().join("hud.exe"), LAYOUT.to_owned()).await.is_err());

    install(&player.state, ready(), closed).await.expect("install");
    let dest = player.dir.path().join("night.zip");
    huds::save(&player.tf("custom"), "night-shift-hud", &dest).expect("save");
    let zip = zip::ZipArchive::new(std::fs::File::open(&dest).expect("open")).expect("zip");
    let mut names: Vec<_> = zip.file_names().map(|n| n.expect("name").into_owned()).collect();
    names.sort_unstable();
    assert_eq!(
        names,
        [
            "night-shift-hud/info.vdf",
            "night-shift-hud/resource/ClientScheme.res",
            "night-shift-hud/scripts/hudlayout.res",
        ]
    );
}
