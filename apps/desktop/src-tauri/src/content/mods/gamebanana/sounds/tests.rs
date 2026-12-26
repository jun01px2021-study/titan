//! Lists from made up answers, and installs against a made up TF2 folder. The
//! archives lie where finished downloads would be: nothing is downloaded.

use md5::{Digest, Md5};
use serde_json::json;
use tokio_util::sync::CancellationToken;

use super::install::{self, Outcome, Question};
use super::list::{self, SoundPage};
use super::placed::{self, Placed, Status};
use super::tests_wav::pcm16;
use super::{kind_of, wav, Kind};
use crate::content::mods::gamebanana::api::Sort;
use crate::content::mods::gamebanana::parse::ModFile;
use crate::content::mods::tests::{zip, Player};
use crate::custom::park::entry_job_key;
use crate::error::{AppError, AppResult};

fn closed() -> Option<bool> {
    Some(false)
}

fn playing() -> Option<bool> {
    Some(true)
}

fn page(files: Vec<ModFile>) -> SoundPage {
    SoundPage {
        id: 7,
        name: "Quake".into(),
        author: "Somebody".into(),
        licence: "CC BY 4.0".into(),
        files,
    }
}

impl Player {
    /// Uses a sound whose downloads are `archives`.
    async fn sound(
        &self,
        kind: Kind,
        archives: &[&[u8]],
        pick: Option<&str>,
    ) -> AppResult<Outcome> {
        let staging = self.tf("titan_staging/packs").join(kind.folder());
        std::fs::create_dir_all(&staging).expect("mkdir");
        let files = archives.iter().zip(1..).map(|(archive, id)| {
            std::fs::write(staging.join(format!("{id}.archive")), archive).expect("archive");
            ModFile {
                id,
                name: format!("sound-{id}.zip"),
                size: archive.len() as u64,
                added: 1,
                downloads: 0,
                md5: hex::encode(Md5::digest(archive)),
                clean: true,
            }
        });
        let page = page(files.collect());
        let cancel = CancellationToken::new();
        install::take(
            self.app.handle(),
            &self.state,
            kind,
            &page,
            pick,
            closed,
            &cancel,
        )
        .await
    }

    async fn in_use(&self) -> Vec<Status> {
        placed::statuses(&self.state.tf2().await.expect("tf2"))
    }

    fn samples(&self, path: &str) -> Vec<i16> {
        let bytes = std::fs::read(self.tf(path)).expect("sound");
        wav::read(&bytes).expect("wav").samples
    }
}

fn installed(outcome: AppResult<Outcome>) -> Placed {
    match outcome.expect("use") {
        Outcome::Installed(placed) => placed,
        Outcome::Choose(question) => panic!("asked: {question:?}"),
    }
}

fn asked(outcome: AppResult<Outcome>) -> Question {
    match outcome.expect("use") {
        Outcome::Choose(question) => question,
        Outcome::Installed(placed) => panic!("installed: {placed:?}"),
    }
}

fn names(question: &Question) -> Vec<(&str, &str)> {
    question
        .options
        .iter()
        .map(|option| (option.folder.as_str(), option.name.as_str()))
        .collect()
}

#[test]
fn both_lists_have_their_own_address() {
    let url = list::index_url(Kind::Hit, "", Sort::Popular, 2);
    assert!(url.contains("/Sound/Index?_nPage=2&"), "{url}");
    assert!(url.contains("Generic_Category%5D=381"), "{url}");
    assert!(!url.contains("Generic_Name"), "{url}");
    let url = list::index_url(Kind::Kill, "a&b", Sort::Newest, 1);
    assert!(url.contains("Generic_Category%5D=2630"), "{url}");
    assert!(url.contains("Generic_Name%5D=contains%2Ca%26b"), "{url}");
}

#[test]
fn a_list_shows_only_what_can_be_used() {
    let preview = |url: &str| json!({ "_aMetadata": { "_sAudioUrl": url } });
    let good = "https://files.gamebanana.com/preview/sounds/a.mp3";
    let answer = json!({
        "_aMetadata": { "_nRecordCount": 30, "_nPerpage": 24, "_bIsComplete": false },
        "_aRecords": [
            { "_idRow": 1, "_sName": "A", "_aSubmitter": { "_sName": "X" }, "_aPreviewMedia": preview(good),
              "_nLikeCount": 3, "_nViewCount": 9, "_tsDateAdded": 5, "_bHasFiles": true, "_aGame": { "_idRow": 297 } },
            { "_idRow": 2, "_sName": "B", "_aPreviewMedia": preview("https://example.com/a.mp3") },
            { "_idRow": 3, "_sName": "No file", "_bHasFiles": false },
            { "_idRow": 4, "_sName": "Adult", "_bHasContentRatings": true },
            { "_idRow": 5, "_sName": "" },
        ],
    });
    let page = list::page(Some(&answer), 1).expect("page");
    assert!(page.more);
    let ids: Vec<u64> = page.sounds.iter().map(|sound| sound.id).collect();
    assert_eq!(ids, [1, 2]);
    assert_eq!(page.sounds[0].preview.as_deref(), Some(good));
    assert_eq!(page.sounds[0].author, "X");
    assert_eq!(page.sounds[0].url, "https://gamebanana.com/sounds/1");
    assert_eq!(
        page.sounds[1].preview, None,
        "only GameBanana's own recordings play"
    );
    assert!(list::page(None, 3).expect("page").sounds.is_empty());
    assert!(list::page(Some(&json!({})), 1).is_err());
}

#[test]
fn a_sound_page_belongs_to_the_sound() {
    let answer =
        json!({ "_idRow": 7, "_sName": "Quake", "_aSubmitter": { "_sName": "X" }, "_aFiles": [] });
    let page = list::sound_page(Some(&answer), 7)
        .expect("page")
        .expect("sound");
    assert_eq!((page.name.as_str(), page.files.len()), ("Quake", 0));
    assert!(list::sound_page(Some(&answer), 8).is_err());
    assert_eq!(list::sound_page(None, 7).expect("page"), None);
}

#[test]
fn both_folders_are_known_by_name() {
    assert_eq!(kind_of("0-Titan-Hitsound"), Some(Kind::Hit));
    assert_eq!(kind_of("0-titan-killsound"), Some(Kind::Kill));
    assert_eq!(kind_of("0-titan-hitsound copy"), None);
    // The Installations page can't move the folder during an install.
    assert_eq!(
        entry_job_key("0-Titan-Hitsound"),
        "content:0-titan-hitsound"
    );
}

#[tokio::test]
async fn the_only_sound_goes_where_tf2_looks() {
    let player = Player::new();
    let archive = zip(&[
        ("Quake/Quake Hit.wav", &pcm16(1, 44_100, &[1, 2, 3])),
        ("Quake/copy.wav", &pcm16(1, 44_100, &[1, 2, 3])),
        ("__MACOSX/Quake/._Quake Hit.wav", b"notes"),
        ("readme.txt", b"hi"),
    ]);
    let placed = installed(player.sound(Kind::Hit, &[&archive], None).await);
    assert_eq!(
        (placed.id, placed.name.as_str(), placed.author.as_str()),
        (7, "Quake", "Somebody")
    );
    assert_eq!(placed.url, "https://gamebanana.com/sounds/7");
    assert_eq!(
        player.samples("custom/0-titan-hitsound/sound/ui/hitsound.wav"),
        [1, 2, 3]
    );
    assert!(!player.tf("titan_staging/packs/0-titan-hitsound").exists());

    // Another one takes its place, and the kill sound is not touched.
    let archive = zip(&[("b.wav", &pcm16(2, 22_050, &[4, 5]))]);
    installed(player.sound(Kind::Hit, &[&archive], None).await);
    assert_eq!(
        player.samples("custom/0-titan-hitsound/sound/ui/hitsound.wav"),
        [4, 5]
    );
    let status = player.in_use().await;
    assert_eq!(
        status[0].mine.as_ref().map(|mine| mine.file_name.as_str()),
        Some("b.wav")
    );
    assert_eq!((status[1].kind, &status[1].mine), (Kind::Kill, &None));
}

#[tokio::test]
async fn several_sounds_are_asked_about_once() {
    let player = Player::new();
    let archive = zip(&[
        ("loud/b.wav", &pcm16(1, 44_100, &[2])),
        ("a.WAV", &pcm16(1, 44_100, &[1])),
        ("broken.wav", b"not a wav"),
    ]);
    let question = asked(player.sound(Kind::Kill, &[&archive], None).await);
    assert_eq!(names(&question), [("", "a.WAV"), ("loud", "b.wav")]);
    assert_eq!(question.unusable, 1);
    assert!(
        !player.tf("custom/0-titan-killsound").exists(),
        "nothing before the answer"
    );

    // The answer needs no second download.
    let pick = question.options[1].id.as_str();
    assert!(install::offered(&player.state, Kind::Kill, 8, pick)
        .await
        .expect("offer")
        .is_none());
    assert!(
        install::offered(&player.state, Kind::Kill, 7, "../../settings")
            .await
            .is_err()
    );
    let (offer, picked) = install::offered(&player.state, Kind::Kill, 7, pick)
        .await
        .expect("offer")
        .expect("open question");
    let handle = player.app.handle();
    let refused = install::place(handle, &player.state, Kind::Kill, &offer, &picked, playing).await;
    assert!(matches!(refused, Err(AppError::GameRunning)));
    assert!(!player.tf("custom/0-titan-killsound").exists());
    installed(install::place(handle, &player.state, Kind::Kill, &offer, &picked, closed).await);
    assert_eq!(
        player.samples("custom/0-titan-killsound/sound/ui/killsound.wav"),
        [2]
    );
}

#[tokio::test]
async fn sounds_named_for_both_kinds_need_no_question() {
    let player = Player::new();
    let (hit, kill) = (pcm16(1, 44_100, &[1]), pcm16(1, 44_100, &[2]));
    let archive = zip(&[
        ("sound/ui/hitsound.wav", &hit),
        ("sound/ui/killsound.wav", &kill),
    ]);
    installed(player.sound(Kind::Kill, &[&archive], None).await);
    assert_eq!(
        player.samples("custom/0-titan-killsound/sound/ui/killsound.wav"),
        [2]
    );
    // Two downloads: the player hears which one is which.
    let other = zip(&[("hitsound.wav", &pcm16(1, 44_100, &[3]))]);
    let question = asked(player.sound(Kind::Hit, &[&archive, &other], None).await);
    assert_eq!(names(&question)[2], ("sound-2.zip", "hitsound.wav"));
}

#[tokio::test]
async fn a_download_without_a_usable_sound_says_why() {
    let player = Player::new();
    let why = |outcome: AppResult<Outcome>| outcome.expect_err("refused").friendly();
    let mp3 = zip(&[("a.mp3", b"ID3")]);
    assert!(why(player.sound(Kind::Hit, &[&mp3], None).await).contains("MP3"));
    let fake = zip(&[("a.wav", b"ID3")]);
    let text = why(player.sound(Kind::Hit, &[&fake], None).await);
    assert_eq!(text, "The sound in this download is not a real WAV file.");
    let text = why(player
        .sound(Kind::Hit, &[&zip(&[("readme.txt", b"hi")])], None)
        .await);
    assert_eq!(text, "There is no sound file in this download.");
    assert!(why(player.sound(Kind::Kill, &[], None).await).contains("no file"));
    assert!(!player.tf("custom/0-titan-hitsound").exists());
    assert!(!player.tf("titan_staging/packs/0-titan-hitsound").exists());
    // One broken download next to a good one is no problem.
    let good = zip(&[("a.wav", &pcm16(1, 44_100, &[1]))]);
    installed(player.sound(Kind::Hit, &[b"no archive", &good], None).await);
}

#[tokio::test]
async fn others_that_bring_the_sound_are_listed_as_tf2_reads_them() {
    let player = Player::new();
    player.write("custom/My HUD/sound/ui/hitsound.wav", "x");
    player.write("custom/!first/sound/UI/HitSound.wav", "x");
    let archive = zip(&[("a.wav", &pcm16(1, 44_100, &[1]))]);
    installed(player.sound(Kind::Hit, &[&archive], None).await);
    let status = player.in_use().await.remove(0);
    let entries: Vec<(&str, bool)> = status
        .entries
        .iter()
        .map(|e| (e.name.as_str(), e.mine))
        .collect();
    assert_eq!(
        entries,
        [
            ("!first", false),
            ("0-titan-hitsound", true),
            ("My HUD", false)
        ]
    );
    assert_eq!(status.entries[1].label, "Quake");
    assert!(player.in_use().await[1].entries.is_empty());
}

#[tokio::test]
async fn back_to_tf2s_own_deletes_only_titans_folder() {
    let player = Player::new();
    player.write("custom/My HUD/sound/ui/hitsound.wav", "x");
    let archive = zip(&[("a.wav", &pcm16(1, 44_100, &[1]))]);
    installed(player.sound(Kind::Hit, &[&archive], None).await);
    let tf2 = player.state.tf2().await.expect("tf2");
    assert!(matches!(
        placed::remove(&tf2, Kind::Hit, playing),
        Err(AppError::GameRunning)
    ));
    assert!(player.tf("custom/0-titan-hitsound").exists());

    // Turned off on the Installations page: still known, and deleted too.
    let off = player.tf("custom_disabled");
    std::fs::create_dir_all(&off).expect("mkdir");
    std::fs::rename(
        player.tf("custom/0-titan-hitsound"),
        off.join("0-titan-hitsound"),
    )
    .expect("move");
    let status = player.in_use().await.remove(0);
    assert!(status.off && status.mine.is_some());
    assert_eq!(status.entries.len(), 1);
    placed::remove(&tf2, Kind::Hit, closed).expect("remove");
    placed::remove(&tf2, Kind::Hit, closed).expect("nothing left is fine");
    assert!(!off.join("0-titan-hitsound").exists());
    assert_eq!(
        player
            .read("custom/My HUD/sound/ui/hitsound.wav")
            .as_deref(),
        Some("x")
    );
    assert!(player.in_use().await[0].mine.is_none());
}

#[test]
fn a_part_of_a_download_stays_for_the_next_try() {
    let staging = tempfile::tempdir().expect("tempdir");
    let at = |name: &str| staging.path().join(name);
    for name in ["1.part", "1.archive", "2.part", "2.archive", "old.wav"] {
        std::fs::write(at(name), "x").expect("write");
    }
    std::fs::create_dir(at("unpacked")).expect("mkdir");
    let file = ModFile {
        id: 1,
        name: "sound.zip".into(),
        size: 1,
        added: 1,
        downloads: 0,
        md5: String::new(),
        clean: true,
    };
    install::tidy(staging.path(), &[file]).expect("tidy");
    assert!(at("1.part").exists() && at("1.archive").exists());
    for name in ["2.part", "2.archive", "old.wav", "unpacked"] {
        assert!(!at(name).exists(), "{name}");
    }
}
