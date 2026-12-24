// Round Start Music and Round Music (#305): two item types that play TF2's own
// music in game, so players download nothing. Round Start Music plays for
// everyone when a round starts, from one random owner; Round Music loops for
// its owner while they fight. The item's `function` is the `slug` of a row here.
//
// The game's copy of these rows is titan-effects/stocksounds.sp; the test
// scripts/game/entrance-spray-sounds.test.ts keeps the two the same. A new
// track is a new row at the END of both: the row number gives the shop item its
// legacy id. A Round Music file must not loop by itself (no loop marker in the
// file), as the plugin plays it again when it ends.
//
// Pure data: web, native and the server import this file.
import type { GameSound, GameSoundQuality } from "./entrance-spray-sounds";

/** The stored item types; the names of their items start with them. */
export const ROUND_START_MUSIC_ITEM_TYPE = "Round Start Music";
export const ROUND_MUSIC_ITEM_TYPE = "Round Music";

/** Their loadout slots, one each (98 is the Join Location). */
export const ROUND_START_MUSIC_SLOT_ID = 99;
export const ROUND_MUSIC_SLOT_ID = 100;

/** The whole server hears it over the first moves of a round. */
export const ROUND_START_MUSIC_MAX_SECONDS = 33;

type Row = readonly [
	slug: string,
	name: string,
	quality: GameSoundQuality,
	seconds: number,
	hear: string,
	file: string,
];

const track = ([slug, name, quality, seconds, hear, file]: Row): GameSound => ({
	file,
	hear,
	name,
	quality,
	seconds,
	slug,
});

const START_ROWS: readonly Row[] = [
	[
		"fortress_reel",
		"Fortress Reel",
		"Common",
		9.2,
		"the Fortress Reel",
		"music/fortress_reel.wav",
	],
	[
		"tank_wave",
		"Tank Wave",
		"Common",
		17.2,
		"the music of a tank wave",
		"music/mvm_start_tank_wave.wav",
	],
	[
		"first_wave",
		"First Wave",
		"Uncommon",
		26.2,
		"the music of a first robot wave",
		"music/mvm_start_wave.wav",
	],
	[
		"last_wave",
		"Last Wave",
		"Uncommon",
		29.7,
		"the music of a last robot wave",
		"music/mvm_start_last_wave.wav",
	],
	[
		"conga",
		"Conga",
		"Rare",
		23,
		"the music of the Conga",
		"music/conga_sketch_167bpm_01-04.wav",
	],
	[
		"bonus_round",
		"Bonus Round",
		"Epic",
		30.5,
		"the music of a bonus round",
		"music/bonus_round_30.wav",
	],
	[
		"kazotsky_kick",
		"Kazotsky Kick",
		"Legendary",
		33,
		"the music of the Kazotsky Kick",
		"music/cossack_sandvich.wav",
	],
];

/** The seconds are exact: the next copy starts when the last one ends. */
const ROUND_ROWS: readonly Row[] = [
	[
		"drunken_pipe_bomb",
		"Drunken Pipe Bomb",
		"Common",
		53.951,
		"Drunken Pipe Bomb",
		"ui/cyoa_musicdrunkenpipebomb.mp3",
	],
	[
		"intruder_alert",
		"Intruder Alert",
		"Common",
		111.629,
		"Intruder Alert",
		"ui/cyoa_musicintruderalert.mp3",
	],
	[
		"right_behind_you",
		"Right Behind You",
		"Common",
		95.486,
		"Right Behind You",
		"ui/cyoa_musicrightbehindyou.mp3",
	],
	[
		"faster_than_a_speeding_bullet",
		"Faster Than a Speeding Bullet",
		"Uncommon",
		83.26,
		"Faster Than a Speeding Bullet",
		"ui/cyoa_musicfasterthanaspeedingbullet.mp3",
	],
	[
		"more_gun",
		"More Gun",
		"Uncommon",
		127.982,
		"More Gun",
		"ui/cyoa_musicmoregun.mp3",
	],
	[
		"playing_with_danger",
		"Playing With Danger",
		"Rare",
		241.327,
		"Playing With Danger",
		"ui/cyoa_musicplayingwithdanger.mp3",
	],
	["medic", "Medic!", "Rare", 165.52, "Medic!", "ui/cyoa_musicmedic.mp3"],
	[
		"carousel_of_curses",
		"Carousel of Curses",
		"Epic",
		43.733,
		"Carousel of Curses",
		"music/carousel_of_curses.wav",
	],
	[
		"team_fortress_2",
		"Team Fortress 2",
		"Legendary",
		67.143,
		"Team Fortress 2",
		"ui/cyoa_musicteamfortress2.mp3",
	],
];

export const ROUND_START_MUSIC: readonly GameSound[] = START_ROWS.map(track);
export const ROUND_MUSIC: readonly GameSound[] = ROUND_ROWS.map(track);

/** One of the slugs and nothing else: the game plays no other track. */
const oneOf = (tracks: readonly GameSound[]): RegExp =>
	new RegExp(`^(?:${tracks.map(({ slug }) => slug).join("|")})$`);

export const ROUND_START_MUSIC_FUNCTION_FORMAT = oneOf(ROUND_START_MUSIC);
export const ROUND_MUSIC_FUNCTION_FORMAT = oneOf(ROUND_MUSIC);
