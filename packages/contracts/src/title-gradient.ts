// Title gradients (#1343): one gradient look for worn titles, shared by the
// site (name-tags/worn-title.tsx, web titles.css) and the game (titan-hud's
// title over the head, include/titan/common/shimmer.inc), built on the
// per-letter engine of #1321.
//
// A gradient is 2 to 8 colour stops, looping back to the first, a period (the
// seconds of one loop) and a mode:
//   - "sweep": each letter its own colour along the gradient, the colours
//     moving left to right; the word spans half the loop.
//   - "pulse": the whole word one colour at a time, blending through the
//     stops.
//
// It travels as one short spec, "<mode> <period> <RRGGBB> <RRGGBB>...", for
// example "sweep 7 9EFFEF D1FFD6 FFF8AD": in a title item's `function` (where
// a plain "RRGGBB" is a solid colour), in the site's TitleRef and in the game
// snapshot (`profile.title.gradient`, stops lifted to read on black).
//
// The Titan+ title, each title of the day and each region owner have a preset,
// found by their registry key; any other title can carry its own spec.
// `blendTitleGradient` works out a full gradient from a few picked colours
// (OKLab, so the steps look even), for the item designer.
//
// Pure functions: web, native and the server import this file.
import type { PlayerRegion } from "./player-regions";
import { liftForGame } from "./title-colour";
import { parseTitleGradient, type TitleGradient } from "./title-gradient-spec";
import { REGION_OWNER_ID_PREFIX } from "./title-ids";
import { PLUS_TITLE_KEY } from "./title-keys";
import type { DailyTitleId } from "./titles-catalog";

export * from "./title-gradient-spec";

/** The same gradient for the game: every stop lifted to read on black. */
export const gameTitleGradient = (gradient: TitleGradient): TitleGradient => ({
	...gradient,
	stops: gradient.stops.map((stop) => liftForGame(stop) ?? stop),
});

/* --------------------------------- presets -------------------------------- */

/** The Titan+ title (#1256, #1321): the seven --titan-accent stops, swept in 7 s. */
export const TITAN_PLUS_GRADIENT: TitleGradient = {
	mode: "sweep",
	period: 7,
	stops: ["9EFFEF", "D1FFD6", "FFF8AD", "A3EDFF", "BDBDFF", "FFB8EB", "FFDDA3"],
};

/**
 * A gradient of its own for each title of the day (#1343, #1432), each with
 * its own pace, drawn from what the title is about: gift wrap, a hard hat's
 * yellow, the light outside the spawn doors through the day, wanted posters,
 * a cart on its rails, unusual hats, a critical hit's red and blue, confetti,
 * a Medic's heart. Every stop reads on black.
 */
export const DAILY_TITLE_GRADIENTS: Readonly<
	Record<DailyTitleId, TitleGradient>
> = {
	"arms-dealer": {
		mode: "sweep",
		period: 7,
		stops: ["B98CFF", "FF9BE8", "8CF0C8"],
	},
	"clock-puncher": {
		mode: "pulse",
		period: 9,
		stops: ["8FB8FF", "C9B8FF", "FFC7A8"],
	},
	"coin-shark": {
		mode: "pulse",
		period: 3,
		stops: ["FF6464", "FFF4A8", "6FB8FF"],
	},
	"contract-killer": {
		mode: "sweep",
		period: 6,
		stops: ["FF7A5C", "F4E2C8", "D99A5B"],
	},
	"crowd-pleaser": {
		mode: "sweep",
		period: 5,
		stops: ["FF7AB8", "FFC04D", "F6FF7A", "6BF0B0", "7FC8FF"],
	},
	"fast-learner": {
		mode: "sweep",
		period: 4,
		stops: ["FFD84A", "FFF6C2", "FF9F43"],
	},
	"gift-giver": {
		mode: "sweep",
		period: 6,
		stops: ["FF6F6F", "FFF1DC", "7FE08A", "FFD27A"],
	},
	"helping-hand": {
		mode: "pulse",
		period: 5,
		stops: ["FF7F8E", "FFE9EC", "FFC46B"],
	},
	"task-master": {
		mode: "sweep",
		period: 5,
		stops: ["6FC3FF", "E4F6FF", "4FE0E0"],
	},
};

const regionGradient = (...stops: string[]): TitleGradient => ({
	mode: "sweep",
	period: 8,
	stops,
});

/** Each region owner's own colours (#1432), the first being its tone. */
export const REGION_TITLE_GRADIENTS: Readonly<
	Record<PlayerRegion, TitleGradient>
> = {
	asia: regionGradient("FF8585", "FFD0D0", "FFC86B"),
	eu: regionGradient("74AEFF", "DCE9FF", "FFE27A"),
	mea: regionGradient("F0D264", "FFF5C9", "E8A95C"),
	na: regionGradient("B79BFF", "F0E6FF", "8FC7FF"),
	oce: regionGradient("FFAA4D", "FFE2B0", "FF8A7A"),
	sa: regionGradient("9BDD5C", "F3FF9E", "4FE0A0"),
	sea: regionGradient("35D6BE", "B8FFE9", "6FE3FF"),
};

/** Key prefix of a title of the day's item ("leaderboard.daily.gift-giver"). */
const DAILY_KEY_PREFIX = "leaderboard.daily.";
/** Key prefix of a region owner's item ("leaderboard.region.sea"). */
const REGION_KEY_PREFIX = "leaderboard.region.";

const dailyGradient = (id: string): TitleGradient | null =>
	Object.hasOwn(DAILY_TITLE_GRADIENTS, id)
		? DAILY_TITLE_GRADIENTS[id as DailyTitleId]
		: null;

const ownerGradient = (region: string): TitleGradient | null =>
	Object.hasOwn(REGION_TITLE_GRADIENTS, region)
		? REGION_TITLE_GRADIENTS[region as PlayerRegion]
		: null;

/** The preset of a title's registry key, null when it has none. */
export function presetTitleGradient(
	key: string | null | undefined
): TitleGradient | null {
	if (key === PLUS_TITLE_KEY) {
		return TITAN_PLUS_GRADIENT;
	}
	if (key?.startsWith(DAILY_KEY_PREFIX)) {
		return dailyGradient(key.slice(DAILY_KEY_PREFIX.length));
	}
	if (key?.startsWith(REGION_KEY_PREFIX)) {
		return ownerGradient(key.slice(REGION_KEY_PREFIX.length));
	}
	return null;
}

/**
 * The gradient of a title by its catalogue id ("gift-giver",
 * "region-owner:sea"), null for an id the catalogue does not know.
 */
export function catalogueTitleGradient(id: string): TitleGradient | null {
	return id.startsWith(REGION_OWNER_ID_PREFIX)
		? ownerGradient(id.slice(REGION_OWNER_ID_PREFIX.length))
		: dailyGradient(id);
}

/**
 * The gradient a title shows: its key's preset, else its own spec (the
 * item's `function`, or a TitleRef's `gradient`). Null for a solid title.
 */
export const titleGradientOf = (title: {
	gradient?: string | null;
	key?: string | null;
}): TitleGradient | null =>
	presetTitleGradient(title.key) ?? parseTitleGradient(title.gradient);
