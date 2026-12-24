# Reversed death cry (#296)

One scream per class, played backwards. The files are not in git (the repo bans
.mp3). They ship on FastDL from the GitHub release
`content-20261224-reversed-death-cry` (a `content.zip` with a copy of this file
at its root), uploaded by `.github/workflows/fastdl-content.yml`.

The GameBanana pack named in #296 is CC BY-NC-ND, which allows no changes, so
nothing of it is used. No Valve sound is used either.

## Sources and licence

Every source page says CC0 1.0 (public domain,
https://creativecommons.org/publicdomain/zero/1.0/), read on 24 Dec 2026. CC0
asks for no credit; the authors are named with thanks.

| File | Author | Source | Name there | Pitch (semitones) |
| --- | --- | --- | --- | --- |
| `scout.mp3` | JohnsonBrandEditing | https://freesound.org/people/JohnsonBrandEditing/sounds/243382/ | human male scream 5 | +1 |
| `soldier.mp3` | insanity54 | https://freesound.org/people/insanity54/sounds/203594/ | man scream.ogg | 0 |
| `pyro.mp3` | Hoggington | https://freesound.org/people/Hoggington/sounds/536719/ | Death scream in mask | 0 |
| `demo.mp3` | joseppujol | https://freesound.org/people/joseppujol/sounds/221544/ | Wounded man scream | -3 |
| `heavy.mp3` | Exewin | https://opengameart.org/content/death-sounds-0 | exewinDeathSoundsPack.zip, 5.ogg | -4 |
| `engie.mp3` | Blankened | https://freesound.org/people/Blankened/sounds/554443/ | Male Death Sound | -1 |
| `medic.mp3` | Artmasterrich | https://freesound.org/people/Artmasterrich/sounds/345456/ | Male_Death_04 | 0 |
| `sniper.mp3` | starkvind | https://freesound.org/people/starkvind/sounds/559975/ | Man dies | -2 |
| `spy.mp3` | csaszi | https://freesound.org/people/csaszi/sounds/492764/ | Wilhelm scream alternative | 0 |

## Edits

Trimmed, reversed, some with a new pitch, short fades, made about as loud as the
death cry 1395 (-12 to -11.5 LUFS, peaks limited). Mono, 44.1 kHz, 128 kbit/s.
The Freesound clips are the MP3 previews of their pages.

## Files

All in `sound/Titan2.1/Content/Items/15/reversed/`.

| File | Bytes | sha256 |
| --- | --- | --- |
| `scout.mp3` | 29257 | 56b91e7b3c08011e3c46819c4f23dd256e96276572795c410af66a023addf686 |
| `soldier.mp3` | 12956 | 7022e1a73dd4a5d8a7172b58d09da42e2c2eecfaf5307fb35b2c6faee9792a40 |
| `pyro.mp3` | 38870 | 43c42c3ba2a3cce336edf59a7809d38b9b2567a6c4567d24e433a78aa8bf2235 |
| `demo.mp3` | 23823 | 4cd9ae78e7d2172bb19c9c345218cfeaf16b521ee6626afed3beeb3325fce437 |
| `heavy.mp3` | 17554 | 02e776475573dd5fbbf9effd303dbf2acaf2bc08d094c3dd52887befa7e70a6f |
| `engie.mp3` | 13374 | 26aa65d7a23514a57b1cd4979da528d897ff79f7e0ee6eef6a21ce3597bcea06 |
| `medic.mp3` | 13374 | 4576ffc97a9cfb84305933a78e156f7b55b3907065dcc810ce3fc779464e2e01 |
| `sniper.mp3` | 12120 | 797a8657f3b451648d705b59f2ae494cbe553637600a123452f61c22b3964a68 |
| `spy.mp3` | 27167 | 285aaeb2ca23cb7b43a365e88d3e625ffff7377f14c9516699b326bd626d6623 |

Used by `titan-effects/voice.sp` (rows `death|reversed`) and
`apps/web/src/lib/item-sound-packs.ts`. Servers offer the files where somebody
wears the item (`titan-effects/worn.sp`). FastDL never replaces a file: ship
changed sounds under a new name.
