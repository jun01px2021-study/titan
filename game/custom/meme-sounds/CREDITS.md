# Meme sounds (#1267, #1341)

Medic Call and Battle Cry items 4040-4049 and 4056-4059 (4050-4055 are left
to the music items of music-items.ts). The sound files are not in git
(the repo bans .mp3). They ship on FastDL from GitHub releases (`content.zip`,
with a copy of this file at its root), uploaded by
`.github/workflows/fastdl-content.yml`:

- `content-20261222-meme-sounds-v2` (#1341): every file listed below.
- `content-20261221-meme-sounds` (#1267): the first six files (`meme_huh`,
  `meme_oof`, `meme_bruh`, `meme_airhorn`, `meme_yeet`, `meme_bonk`), generic
  CC0 clips from Freesound. No item uses them any more; they stay on FastDL
  because the upload never deletes.

## Sources and licences

#1341 (CEO decision): use the real, well-known viral meme sounds that players
recognise instead of generic clips. These are short excerpts of viral memes.
None of them is under a free licence: the rights stay with their original
creators. The clips were taken from user uploads on myinstants.com, which
states no licence for them.

| File | Item | Meme | Source clip |
| --- | --- | --- | --- |
| `sound/Titan2.1/Content/Items/7/meme_huh_cat.mp3` | 4040 Medic Call: Huh Cat | the viral "Huh?" cat | https://www.myinstants.com/en/instant/huh-cat-short-64997/ |
| `sound/Titan2.1/Content/Items/7/meme_roblox_oof.mp3` | 4041 Medic Call: Roblox Oof | the old Roblox death sound | https://www.myinstants.com/media/sounds/og-roblox-death-sound-effect-uhh-oof.mp3 |
| `sound/Titan2.1/Content/Items/7/meme_bruh_classic.mp3` | 4042 Medic Call: Bruh | the "Bruh" sound effect | https://www.myinstants.com/media/sounds/bruh-sound-effect_WstdzdM.mp3 |
| `sound/Titan2.1/Content/Items/7/meme_vine_boom.mp3` | 4046 Medic Call: Vine Boom | the Vine boom | https://www.myinstants.com/media/sounds/vine-boom.mp3 |
| `sound/Titan2.1/Content/Items/7/meme_emotional_damage.mp3` | 4047 Medic Call: Emotional Damage | Steven He, "Emotional damage!" | https://www.myinstants.com/media/sounds/emotional-damage-steven-he.mp3 |
| `sound/Titan2.1/Content/Items/7/meme_emergency_meeting.mp3` | 4048 Medic Call: Emergency Meeting | the Among Us (Innersloth) emergency meeting alarm | https://www.myinstants.com/media/sounds/emergency-meeting.mp3 |
| `sound/Titan2.1/Content/Items/6/meme_mlg_airhorn.mp3` | 4043 Battle Cry: MLG Air Horn | the MLG air horn | https://www.myinstants.com/media/sounds/airhorn-mlg.mp3 |
| `sound/Titan2.1/Content/Items/6/meme_yeet_vine.mp3` | 4044 Battle Cry: Yeet | the "Yeet!" Vine | https://www.myinstants.com/media/sounds/yeet.mp3 |
| `sound/Titan2.1/Content/Items/6/meme_cheems_bonk.mp3` | 4045 Battle Cry: Bonk | the Cheems "bonk" | https://www.myinstants.com/media/sounds/bonk_7zPAD7C.mp3 |
| `sound/Titan2.1/Content/Items/6/meme_metal_pipe.mp3` | 4049 Battle Cry: Metal Pipe | the falling metal pipe | https://www.myinstants.com/media/sounds/metal-pipe-falling-sound-effect.mp3 |
| `sound/Titan2.1/Content/Items/6/meme_fbi_open_up.mp3` | 4056 Battle Cry: FBI Open Up | "FBI, open up!" | https://www.myinstants.com/media/sounds/fbi-open-up-sfx.mp3 |
| `sound/Titan2.1/Content/Items/6/meme_taco_bell.mp3` | 4057 Battle Cry: Taco Bell Bong | the Taco Bell bong | https://www.myinstants.com/media/sounds/taco-bell-bong-sfx_u5kuUya.mp3 |
| `sound/Titan2.1/Content/Items/6/meme_fart_reverb.mp3` | 4058 Battle Cry: Fart with Reverb | the fart with reverb | https://www.myinstants.com/media/sounds/fart-with-reverb.mp3 |
| `sound/Titan2.1/Content/Items/6/meme_anime_wow.mp3` | 4059 Battle Cry: Anime Wow | the anime "Wow" | https://www.myinstants.com/media/sounds/anime-wow-sound-effect-mp3cut.mp3 |

## Edits

All files: cut to under 2 s, mixed to one channel, 5 ms fade in and a short
fade out, then levelled to -7.5 LUFS integrated (EBU R128, the median of 22
existing Medic Call and Battle Cry item files measured the same way) with a
limiter at -1 dBFS, and written as 128 kbps 44.1 kHz stereo MP3 with both
channels the same and no tags. Stereo like most existing item sounds: the
first six were mono, which the game plays positioned and so quieter.
Loudness is measured on the file as shipped, with clips under 3 s looped for
the measurement so the 400 ms gating blocks cover them.

| File | Cut from the source | Length | LUFS | Peak dBFS | sha256 |
| --- | --- | --- | --- | --- | --- |
| 7/meme_huh_cat.mp3 | 0-0.42 s | 0.42 s | -7.4 | -1.4 | 41cbcb9f6c0c5c564b205041d2380b0926d2d79c3ab1287a77122ef39fd2cd7f |
| 7/meme_roblox_oof.mp3 | 0-0.42 s | 0.42 s | -7.4 | -1.5 | bc896968c9929963447af19cdbc4a7beda60cbdec315085eaa984700f23ed80d |
| 7/meme_bruh_classic.mp3 | 0-0.60 s | 0.60 s | -7.6 | -1.2 | 5ed9ac44565c1ced628f2a7eab4cd2e370b3cb1abd1bab4850294636a2929730 |
| 7/meme_vine_boom.mp3 | 0.07-1.25 s | 1.18 s | -7.9 | -1.2 | ea6afe1373f5e772cfdf17a3190a68e7fc31ddb2dd95232f097556424b4d44aa |
| 7/meme_emotional_damage.mp3 | 0.20-2.56 s, sped up 1.25x | 1.90 s | -7.5 | -3.2 | 790c2d5d7bcf5793f8cde9f4d5ebd660ce9b983889fa51916ca950cbed3d6230 |
| 7/meme_emergency_meeting.mp3 | 0.12-2.00 s | 1.88 s | -8.3 | -0.9 | f9dd5267d37353ffb9199e852d91f8dcca5f1a544468737f3eff1c40fa995c8d |
| 6/meme_mlg_airhorn.mp3 | 0.14-2.04 s | 1.90 s | -7.4 | -1.4 | f8a8030f230b96b5448a77df2ecaf93b9e1f76cf9d5c535bee83d0b141cd822b |
| 6/meme_yeet_vine.mp3 | 0.18-0.78 s | 0.60 s | -7.6 | -1.2 | 104c0abfd3e8684f0f73ddaa0cfdbf1064a387299fd20c95279376b6c57a6147 |
| 6/meme_cheems_bonk.mp3 | whole clip | 0.43 s | -7.6 | -1.4 | eae8b3f9d7d622b2d5ecc83161a3aca24042670e83c72f125c881ac12501b8b0 |
| 6/meme_metal_pipe.mp3 | 0-1.90 s | 1.90 s | -7.6 | -0.7 | 354c84487ec7da220b0003e43f6a6860b7f33b6dcae8e0fc178c258fd4d65ff7 |
| 6/meme_fbi_open_up.mp3 | 0.14-2.00 s | 1.86 s | -7.7 | -1.2 | fa0865a3b40d79af8c9d8cd384ed1f2956f66300222ff6ca1b98ff8731319180 |
| 6/meme_taco_bell.mp3 | 0.05-1.85 s | 1.80 s | -7.6 | -1.1 | 68049d14cc138979093ddfab48b898dca5ec886952c161ad56deafbc0fbc06ed |
| 6/meme_fart_reverb.mp3 | 0-1.90 s | 1.90 s | -8.4 | -1.1 | 4483c150a96fe623c36cfe851bc7840e8b78137a3a0e9337af0916514b56d9b8 |
| 6/meme_anime_wow.mp3 | 0.20-2.10 s | 1.90 s | -7.6 | -1.3 | 19c9d69343cdfc8dac0ae453e22560989bef99821d746893f04e0e89d22c677b |

The first six files measured -9.9 to -12.7 LUFS the same way (mono), the
existing items -16.6 to -2.5 (median -7.5).

## How they reach players

- FastDL: the releases above. `fastdl-sync` never replaces a file, so a
  changed sound needs a new name.
- Servers: `titan-effects/voice.sp` (`g_FastDlSounds`) lists each file, and
  `worn.sp` adds those used on the server to the downloads table, so clients
  fetch them from FastDL. Servers do not need a copy; the plugin auto-update
  carries the change.
- Site: the item page play button (#638) loads the same files through
  `/item-sounds/<6|7>/<name>.mp3`.
- Shop: the API ensure job (`meme-sounds.ts`) adds each item once its file
  answers on FastDL, and points the items people already own (4040-4045) at
  their new file, name and description the same way, keeping their ids.

If the Titan Core content pack later carries these files, the generated
`content-defaults.txt` lists them and the `g_FastDlSounds` entries can go.
