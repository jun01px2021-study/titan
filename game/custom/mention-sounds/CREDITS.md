# Mention sounds (#2013)

What a player hears when somebody mentions them, in game and on titan.tf. The
sound files are not in git (the repo bans .mp3). They ship on FastDL from the
GitHub release `content-20261225-mention-sounds` (a `content.zip` with a copy of
this file at its root), uploaded by `.github/workflows/fastdl-content.yml`.

Every sound is titan.tf's own, made by `make-sounds.py` in this folder from sine
waves and noise. There is no recording or sample behind any of them, and none
comes from the app it is named after. The free sounds with the name of an app
are new sounds in the same spirit: short plucks, bubbles, a whistle, a knock.
They play other notes than the app does. They are free picks for everyone and
never an item, so they are never sold, dropped or traded, and staff can switch
each one off on `/admin/flags`.

| File | Sound | Length | Bytes | sha256 |
| --- | --- | --- | --- | --- |
| `sound/Titan2.1/Content/Items/107/free_titan.mp3` | Free: Titan | 1.70 s | 21335 | aefa472421ac9e68652454952322bb9619e3c18d289534ea12a82669cd7b0ad3 |
| `sound/Titan2.1/Content/Items/107/free_skype.mp3` | Free: Skype | 0.75 s | 9737 | 4501b5a965691da44426bee9c9aa14585a83ccd2fb7a6939d810f8908bcfdd5d |
| `sound/Titan2.1/Content/Items/107/free_teams.mp3` | Free: Microsoft Teams | 1.00 s | 12872 | 6c32c1090503b49949363e1a540942c2b2294e9e010564a174e1a0c6cdb434d5 |
| `sound/Titan2.1/Content/Items/107/free_discord.mp3` | Free: Discord | 0.60 s | 7856 | 0fa5ff82a40b8486e5b17afbb0de4b0cb97c78f45edbc875e0623937ad13e152 |
| `sound/Titan2.1/Content/Items/107/free_whatsapp.mp3` | Free: WhatsApp | 0.40 s | 5662 | 710384a242a42077e7e3a7cf00dbe8174bc5795e70dbbea4007597d899f5cab8 |
| `sound/Titan2.1/Content/Items/107/free_telegram.mp3` | Free: Telegram | 0.90 s | 11618 | a4ba6dc164efdf4901bb395695be3d06beeb5ef2057b10df65aecd75ec7787b9 |
| `sound/Titan2.1/Content/Items/107/free_slack.mp3` | Free: Slack | 0.65 s | 8483 | f3566cd678488b8a732e7e77bd1f81c2d4b5f87b0823c846122f6da12c8d5056 |
| `sound/Titan2.1/Content/Items/107/free_msn.mp3` | Free: MSN Messenger | 1.40 s | 17574 | 4a3801afa2344de74a42af09f4c3abd05d47f95ed6e2ae0d08cf8db07dc456ee |
| `sound/Titan2.1/Content/Items/107/free_icq.mp3` | Free: ICQ | 0.65 s | 8483 | a48defe234685902548f6cb38275b9bac72f90e73abb43e184fa069d21333aba |
| `sound/Titan2.1/Content/Items/107/free_steam.mp3` | Free: Steam | 0.90 s | 11618 | 41c7b39c26e846256b20813c6d6544fce2a6b0993d8256746e68b3d694ad8837 |
| `sound/Titan2.1/Content/Items/107/wood_knock.mp3` | Mention Sound: Wood Knock | 0.70 s | 9110 | d379889c36b2362235db327608db06546ea96ba271d9fcc63ca2329d7243e385 |
| `sound/Titan2.1/Content/Items/107/water_drop.mp3` | Mention Sound: Water Drop | 1.20 s | 15066 | abefa9c47c2881b8519a3dc19e516ea7d702e82c621d590b74b458a3eaaf86c6 |
| `sound/Titan2.1/Content/Items/107/marimba.mp3` | Mention Sound: Marimba | 1.10 s | 14126 | 524c3cda9a117f38190303dcc14522aaf70792d9101a78a8c116751a726d5782 |
| `sound/Titan2.1/Content/Items/107/arcade_coin.mp3` | Mention Sound: Arcade Coin | 0.80 s | 10364 | aec2e62aebedca8c471f277a29cce9f3271cb82ff476aecb97f04931bd664536 |
| `sound/Titan2.1/Content/Items/107/music_box.mp3` | Mention Sound: Music Box | 2.00 s | 24784 | 5be9d43ff43cac844f6974d7c46c96425d5677e5ee36187f0f93bdd9212691e1 |
| `sound/Titan2.1/Content/Items/107/sonar.mp3` | Mention Sound: Sonar | 2.40 s | 29486 | 38be041f460282a3b0afdc51780596f26461fccad010ba7dca1c614430d1165a |
| `sound/Titan2.1/Content/Items/107/crystal_glasses.mp3` | Mention Sound: Crystal Glasses | 2.20 s | 27291 | 69138c469063209b09742f02c884a3eabf89866cdbdc23bd220a2e3f78d69dcd |
| `sound/Titan2.1/Content/Items/107/golden_fanfare.mp3` | Mention Sound: Golden Fanfare | 2.30 s | 28545 | 0c0c2d604a6758dea48cf907e96b8f954f56eebe75574d5972c266e3de658747 |

All are mono 44.1 kHz, 96 kbps, without tags. The loudest 400 ms of each is
about -17.5 LUFS (ITU-R BS.1770), so none is louder than the next, with peaks
under -2 dBFS. None is longer than 3 seconds.

## How they reach players

- In game: `titan-effects/voice.sp` lists every file. A server offers those used
  there to players who allow custom downloads, and Titan Launcher installs them.
- On the site: `/item-sounds/107/<file>.mp3` reads them from FastDL.

## Adding more

1. Add the function to `make-sounds.py` and run
   `python make-sounds.py <output folder>` (numpy and ffmpeg). The rows of the
   table above come out of it.
2. Give a new sound a new file name: FastDL never replaces a file.
3. Free sounds: add at the END of `FREE_MENTION_SOUNDS` in
   `packages/contracts/src/mention-sounds.ts` and of the list in
   `titan-effects/mentionsound.sp`, with a feature flag for an app sound. Shop
   items: add at the END of `MENTION_SOUNDS`.
4. Add the file to `titan-effects/voice.sp` and ship a new content release.
