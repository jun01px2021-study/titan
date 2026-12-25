// The colours and the id prefix of the titles, apart from their catalogue
// (./titles-catalog, which has every title's name and wording): a page that
// only draws a name or a badge loads this and not those texts.
//
// Pure data, no imports: web, native and the server import this file.

/**
 * The colours a title can have (web chip fill and chat tag): one per family
 * of the titles of the day, and one for each region owner, named after the
 * region (#1432).
 */
export const TITLE_TONES = [
	"gold",
	"red",
	"blue",
	"green",
	"sea",
	"eu",
	"na",
	"sa",
	"oce",
	"asia",
	"mea",
] as const;
export type TitleTone = (typeof TITLE_TONES)[number];

/** Chat colour of each tone (RRGGBB): the tag before the name in game. */
export const TITLE_TONE_HEX: Readonly<Record<TitleTone, string>> = {
	asia: "FF8585",
	blue: "7DB4E6",
	eu: "74AEFF",
	gold: "E7B53B",
	green: "8CC152",
	mea: "F0D264",
	na: "B79BFF",
	oce: "FFAA4D",
	red: "F2695C",
	sa: "9BDD5C",
	sea: "35D6BE",
};

/** The id of a region owner title is this and the region: "region-owner:sea". */
export const REGION_OWNER_ID_PREFIX = "region-owner:";
