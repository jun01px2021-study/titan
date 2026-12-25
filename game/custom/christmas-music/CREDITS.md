# Christmas music (#305, #932)

Spawn Music and Dispenser Music items 4050-4051 (Jingle Bells) and Spawn Music
items 4060-4066 (seven more carols). The sound files are not in git (the repo
bans .mp3). They ship on FastDL from the GitHub releases
`content-20261222-christmas-music` (Jingle Bells) and
`content-20261222-christmas-carols` (the others; each a `content.zip` with a
copy of this file at its root), uploaded by `.github/workflows/fastdl-content.yml`.

The tunes are in the public domain: Jingle Bells (James Lord Pierpont, 1857),
Deck the Halls (Welsh traditional), We Wish You a Merry Christmas (English
traditional), Joy to the World (Lowell Mason, 1839), Silent Night (Franz Xaver
Gruber, 1818), O Christmas Tree (German traditional), The First Noel (English
traditional) and God Rest Ye Merry, Gentlemen (English traditional). The
arrangement and the sound are titan.tf's own: the website's
Christmas music (`apps/web/src/components/seasonal/music/christmas.ts`,
celesta, electric piano, pad, bass and sleigh bells, all synthesized), with no
recording or sample behind it.

| File | Item | Format | Length | Bytes | sha256 |
| --- | --- | --- | --- | --- | --- |
| `sound/Titan2.1/Content/Items/78/xmas_jingle_bells.mp3` | Spawn Music: Jingle Bells (Titan Christmas 2026) | stereo 44.1 kHz, 112 kbps | 77.14 s | 1081050 | 94ecf7aa6307a887bbaadc79598c8c41741763a4a285a8973eb7c5b99d442509 |
| `sound/Titan2.1/Content/Items/22/xmas_jingle_bells.mp3` | Dispenser Music: Jingle Bells (Titan Christmas 2026) | mono 44.1 kHz, 64 kbps | 77.14 s | 617742 | 813b8119f7c20e0ebd91e158e6f1721f8b6bf5e136a99660b839545c9d24490b |
| `sound/Titan2.1/Content/Items/78/xmas_deck_the_halls.mp3` | Spawn Music: Deck the Halls (Titan Christmas 2026) | stereo 44.1 kHz, 112 kbps | 80.00 s | 1120913 | 87aa399d3bef3d19ddd7c1d94bdb6f1a119f62e1e662eb51af38c396a3e44167 |
| `sound/Titan2.1/Content/Items/78/xmas_we_wish_you.mp3` | Spawn Music: We Wish You a Merry Christmas (Titan Christmas 2026) | stereo 44.1 kHz, 112 kbps | 49.09 s | 688273 | a1e2f1956658c5ef2ecc50cc4a673eac11ec3960ded57e649aae00f101ec4cd6 |
| `sound/Titan2.1/Content/Items/78/xmas_joy_to_the_world.mp3` | Spawn Music: Joy to the World (Titan Christmas 2026) | stereo 44.1 kHz, 112 kbps | 60.00 s | 840776 | 502db57b0b1f5a3557ffd1394b66632dd64e5b5f70086badd55ea19723da71e0 |
| `sound/Titan2.1/Content/Items/78/xmas_silent_night.mp3` | Spawn Music: Silent Night (Titan Christmas 2026) | stereo 44.1 kHz, 112 kbps | 60.00 s | 840776 | 15ce073343b5121fdeb6aea8150d1d06052f429da90711c54d4905eea30f5771 |
| `sound/Titan2.1/Content/Items/78/xmas_o_christmas_tree.mp3` | Spawn Music: O Christmas Tree (Titan Christmas 2026) | stereo 44.1 kHz, 112 kbps | 67.50 s | 945736 | 1a14c5dab6d03e1a020acbf6532f0f82382f28867589b719712ba0880026c9dd |
| `sound/Titan2.1/Content/Items/78/xmas_first_noel.mp3` | Spawn Music: The First Noel (Titan Christmas 2026) | stereo 44.1 kHz, 112 kbps | 50.40 s | 706559 | 97fedd4ec0acbf72d0ff0186d72664a7158f85c59f2761f906c10006236437ce |
| `sound/Titan2.1/Content/Items/78/xmas_god_rest_ye.mp3` | Spawn Music: God Rest Ye Merry, Gentlemen (Titan Christmas 2026) | stereo 44.1 kHz, 112 kbps | 86.90 s | 1217462 | ce043099ffde6783b9d7bae0abcafdd5d51785f7333a5a5d79374454436b2a24 |

## How it was made

The site's `christmas()` piece, pinned to Jingle Bells, ran against an offline
copy of `kit.ts`: the same instruments, envelopes, filters (WebAudio biquad
formulas), panners, ping-pong echo (0.42 s) and room (a 2.6 s decaying noise
impulse, normalized as a ConvolverNode does). It played the carol's 36 bars
(2 lead-in, 32 tune, 2 ending) at 112 bpm, and the tails that ring past the
last bar were folded onto the start, so the 77.14 s file loops without a seam.
The item functions say `xmas_jingle_bells,77.14`, the loop length.

The seven other carols were rendered the same way, each pinned to its own tune
at its own speed; their item functions carry the lengths in the table.

Levels: the spawn file is about -16 LUFS with a -3.5 dBFS peak, as it plays
straight to the player; the dispenser file is mono, about -14 LUFS with a
-1 dBFS peak (limiter), near the other dispenser themes. Both have no tags.

## How they reach players

- FastDL: the releases above. `fastdl-sync` never replaces a file, so a changed
  sound needs a new name.
- Servers: `titan-effects/voice.sp` (`g_FastDlSounds`) lists each file, and
  `worn.sp` adds those used on the server to the downloads table, so clients
  fetch them from FastDL. The plugin auto-update carries the change.
- Site: the item page play button loads the same files through
  `/item-sounds/<78|22>/xmas_jingle_bells.mp3`.
- Shop: the API ensure job (`music-items.ts`) adds each item once its file
  answers on FastDL.

## Adding more

Another carol or a seasonal track (#162): render it the same way under a new
name, ship it in a new `content-*` release, add it to `g_FastDlSounds` and add
its items to `music-items.ts`.
