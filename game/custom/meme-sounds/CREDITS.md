# Meme sounds (#1267)

Medic Call and Battle Cry items 4040-4045. The sound files are not in git
(the repo bans .mp3). They ship on FastDL from the GitHub release
`content-20261221-meme-sounds` (`content.zip`, with a copy of this file at
its root), uploaded by `.github/workflows/fastdl-content.yml`.

Every file is CC0 1.0 (public domain dedication,
https://creativecommons.org/publicdomain/zero/1.0/). No attribution is
required; the authors are listed anyway.

| File | Item | Source | Author | Licence |
| --- | --- | --- | --- | --- |
| `sound/Titan2.1/Content/Items/7/meme_huh.mp3` | Medic Call: Huh? | https://freesound.org/people/deleted_user_2104797/sounds/166129/ | deleted Freesound user | CC0 1.0 |
| `sound/Titan2.1/Content/Items/7/meme_oof.mp3` | Medic Call: Oof | https://freesound.org/people/unfa/sounds/719053/ | unfa | CC0 1.0 |
| `sound/Titan2.1/Content/Items/7/meme_bruh.mp3` | Medic Call: Bruh | https://freesound.org/people/Autellaem/sounds/534387/ | Autellaem | CC0 1.0 |
| `sound/Titan2.1/Content/Items/6/meme_airhorn.mp3` | Battle Cry: Air Horn | https://freesound.org/people/neopolitansixth/sounds/547020/ | neopolitansixth | CC0 1.0 |
| `sound/Titan2.1/Content/Items/6/meme_yeet.mp3` | Battle Cry: Yeet! | https://freesound.org/people/KeenanAXQuinn/sounds/586894/ | KeenanAXQuinn | CC0 1.0 |
| `sound/Titan2.1/Content/Items/6/meme_bonk.mp3` | Battle Cry: Bonk | https://freesound.org/people/cb9382/sounds/871193/ | cb9382 | CC0 1.0 |

The "huh" cat meme is not freely licensed, so it is not used. Medic Call: Huh?
is a CC0 recording of a person saying "Huh?" instead.

## Edits

All files: trimmed to under 2 s, mono 44.1 kHz, 5 ms fade in and 30 ms fade
out, levelled so the loudest moment matches stock TF2 voice lines (about -9 to
-11 LUFS momentary) with a limiter at -1 dBFS, 128 kbps MP3 with no tags, the
same format as the other item voice lines.

| File | Edit | Length | Bytes | sha256 |
| --- | --- | --- | --- | --- |
| 7/meme_huh.mp3 | cut 0.60-1.08 s, denoised | 0.52 s | 8359 | 2df57d042792d5436eaf6cde42c210539c5ebde5fe6e37fd7014411c384b67e7 |
| 7/meme_oof.mp3 | levelled only | 0.31 s | 5015 | 7d269323f64e7354dbdc4363a7dbea3f11c9204424174f6468d54f87669b6960 |
| 7/meme_bruh.mp3 | levelled only | 0.76 s | 12120 | a91efbc4a6f87389d0371b90fc3411259819197c192a8a149cff6bf9b4131ce1 |
| 6/meme_airhorn.mp3 | cut 0-1.9 s | 1.93 s | 30929 | ef49843257ad704e51dc9fc850ebbe4897d77e8f521067bdce349a9167846d9b |
| 6/meme_yeet.mp3 | cut 0.50-1.66 s | 1.20 s | 19226 | a2cfa9414d4eece46784a85663975f20a4a1cdfb9c673d3c90988897b72e80ed |
| 6/meme_bonk.mp3 | levelled only | 0.52 s | 8359 | 6e2f7d7b94f47e7784ec1f473853ee266e5ac0ed594671b89dc994ed2852aea8 |

## How they reach players

- FastDL: the release above. `fastdl-sync` never replaces a file, so a fixed
  sound needs a new name.
- Servers: `titan-effects/voice.sp` (`g_FastDlSounds`) adds each file to the
  downloads table, so clients fetch them from FastDL. Servers do not need a
  copy; the plugin auto-update carries the change.
- Site: the item page play button (#638) loads the same files through
  `/item-sounds/<6|7>/<name>.mp3`.
- Shop: the API ensure job (`meme-sounds.ts`) adds each item once its file
  answers on FastDL.

If the Titan Core content pack later carries these files, the generated
`content-defaults.txt` lists them and the `g_FastDlSounds` entries can go.
