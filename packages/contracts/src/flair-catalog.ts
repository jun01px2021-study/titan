// The flair catalogue without zod, for client bundles
// (`@hype/contracts/flair` re-exports it next to its schemas).
//
// Flair is the profile cosmetics a player wears on the site: an avatar hat,
// an avatar frame, an avatar backdrop, a nameplate behind the name in lists, a
// profile effect, a profile banner, a name style and a medal next to the name.
// A profile theme (./flair-themes) is all of those but the hat and the medal in
// one item, with a page scene and colours of its own.
// Art is drawn in CSS and inline SVG by the web app
// (apps/web/src/components/flair), or is a picture of its own per item (the
// drawn looks, ./flair-drawing); this list holds ids, names and how to get
// each one (`source`). Some items are sold for credits in the shop; the rest
// are earned: by battle pass levels, achievements and contracts, by a season's campaign contract, on a birthday, or from the
// legacy roster.
//
// A season item is not sold or given away: it is the reward of that season's
// challenge pack (#1751, apps/server/src/services/challenges/season-pack.ts),
// never of a count of contracts turned in. It is earned while the season is
// open, and it is kept afterwards.
//
// A medal (kind `badge`) is not sold either: it is a legacy medal of a Titan 2
// player, read from the legacy roster (./flair-legacy). Birthday hats:
// ./flair-birthday; Titan birthday hats (event items): ./flair-titan-birthday.
//
// Split by responsibility: ./flair-source (how an item is got, prices, the
// earned table), ./flair-item (kinds, seasons, the item builder),
// ./flair-items-avatar and ./flair-items-profile (the lists), ./flair-drawn-*
// (the drawn looks, their words in ./flair-words), ./flair-legacy
// (the medals' rules). This file joins them and answers lookups; import from
// here.
import { BIRTHDAY_FLAIR } from "./flair-birthday";
import { DRAWN_FRAMES } from "./flair-drawn-frames";
import { DRAWN_PLATES } from "./flair-drawn-plates";
import { FLAIR_KINDS, type FlairItem, type FlairKind } from "./flair-item";
import { AVATAR_FLAIR } from "./flair-items-avatar";
import { PROFILE_FLAIR } from "./flair-items-profile";
import { cleanBadgeYear, LEGACY_BADGE_TITAN2 } from "./flair-legacy";
import type { FlairSourceKind } from "./flair-source";
import { isThemeCover, THEME_FLAIR, themeOfPiece } from "./flair-themes";
import { TITAN_BIRTHDAY_FLAIR } from "./flair-titan-birthday";
import { cleanOwnTheme, OWN_THEME_ID, type OwnTheme } from "./theme-look";

export * from "./flair-item";
export * from "./flair-legacy";
export * from "./flair-source";
export * from "./flair-themes";

export const FLAIR: readonly FlairItem[] = [
	...AVATAR_FLAIR,
	...PROFILE_FLAIR,
	...DRAWN_FRAMES,
	...DRAWN_PLATES,
	...BIRTHDAY_FLAIR,
	...TITAN_BIRTHDAY_FLAIR,
	...THEME_FLAIR,
];

/** Longest item id (request validation). */
export const FLAIR_ITEM_ID_MAX = 64;

/**
 * What a player wears: one item id per kind, or none. `badgeYear` is the
 * year on a worn Titan 2 Legacy medal; only the server writes it, from the
 * legacy roster, and it is dropped with any other badge.
 *
 * A worn `theme` shows its own piece for every kind it covers, over what the
 * player wore before. Those stay stored, so they are back when the theme goes.
 * `themeOver` names the kinds the player swapped after putting the theme on:
 * their own piece shows there instead of the theme's.
 *
 * A Titan+ member's own theme (#1783) sits in the same slot under
 * OWN_THEME_ID, with the whole design in `own` (./theme-look).
 */
export type FlairLoadout = Partial<Record<FlairKind, string>> & {
	badgeYear?: number;
	own?: OwnTheme;
	themeOver?: FlairKind[];
};

const BY_ID = new Map(FLAIR.map((i) => [i.id, i]));

/** The catalogue entry for `id`, if any. */
export const findFlairItem = (id: string): FlairItem | undefined =>
	BY_ID.get(id);

/** True for a piece of `kind`: an item, or the matching piece of a theme. */
export const isKnownPiece = (kind: FlairKind, id: string): boolean =>
	BY_ID.get(id)?.kind === kind || themeOfPiece(id, kind) !== undefined;

/** Items of one kind, in catalogue order. */
export const flairOfKind = (kind: FlairKind): FlairItem[] =>
	FLAIR.filter((i) => i.kind === kind);

/** True for a season item: earned with its season's challenge pack, never sold. */
export const isSeasonFlair = (i: Pick<FlairItem, "season">): boolean =>
	i.season !== undefined;

/** Season items, in catalogue order. */
export const SEASON_FLAIR: readonly FlairItem[] = FLAIR.filter(isSeasonFlair);

/** True while the item's season is open at `now` (UTC milliseconds). */
export const seasonOpen = (
	i: Pick<FlairItem, "season">,
	now: number
): boolean =>
	i.season !== undefined && now >= i.season.from && now < i.season.until;

/** Shop price in credit cents, or null for an item that is not sold. */
export const flairPriceCents = (i: Pick<FlairItem, "source">): number | null =>
	i.source.kind === "shop" ? i.source.cents : null;

/**
 * True only for a shop item: the one kind that may ever be traded, listed on
 * the Marketplace or refunded for credits. Earned and season items can be
 * farmed (kills with a second account), so letting them turn
 * into credits would make farming pay; medals and birthday hats are never
 * sold. Every trade, listing or refund path must ask this first (Security
 * review of Flair sources, 30 Nov 2026).
 */
export const flairTradeable = (i: Pick<FlairItem, "source">): boolean =>
	i.source.kind === "shop";

/** Items of one source, in catalogue order. */
export const flairOfSource = (kind: FlairSourceKind): FlairItem[] =>
	FLAIR.filter((i) => i.source.kind === kind);

/** The kinds swapped over a worn theme: known, and with a piece of their own. */
function cleanOver(raw: unknown, worn: FlairLoadout): FlairKind[] | undefined {
	if (!(worn.theme && Array.isArray(raw))) {
		return;
	}
	const sent: unknown[] = raw;
	const over = FLAIR_KINDS.filter(
		(kind) => sent.includes(kind) && isThemeCover(kind) && worn[kind]
	);
	return over.length > 0 ? over : undefined;
}

/**
 * A stored or sent loadout cleaned to known ids of the right kind. Anything
 * else (an id that left the catalogue, a hat id in the frame slot, a non
 * string) is dropped, so the clients only ever draw known art. `badgeYear`
 * stays only next to a worn Titan 2 Legacy medal and only as a real year;
 * `themeOver` only next to a worn theme, for kinds with a piece of their own;
 * `own` only with OWN_THEME_ID in the theme slot, and that id only with it.
 */
export function cleanLoadout(raw: unknown): FlairLoadout {
	const out: FlairLoadout = {};
	if (!raw || typeof raw !== "object") {
		return out;
	}
	const record = raw as Record<string, unknown>;
	for (const kind of FLAIR_KINDS) {
		const id = record[kind];
		if (typeof id === "string" && BY_ID.get(id)?.kind === kind) {
			out[kind] = id;
		}
	}
	const year = cleanBadgeYear(record.badgeYear);
	if (out.badge === LEGACY_BADGE_TITAN2 && year !== undefined) {
		out.badgeYear = year;
	}
	const own =
		record.theme === OWN_THEME_ID
			? cleanOwnTheme(record.own, isKnownPiece)
			: undefined;
	if (own) {
		out.own = own;
		out.theme = OWN_THEME_ID;
	}
	const over = cleanOver(record.themeOver, out);
	if (over) {
		out.themeOver = over;
	}
	return out;
}

/** True when a worn theme shows its own piece in place of the player's. */
export const themeHides = (
	loadout: FlairLoadout | null | undefined,
	kind: FlairKind
): boolean =>
	loadout?.theme !== undefined &&
	isThemeCover(kind) &&
	!loadout.themeOver?.includes(kind);

/**
 * The loadout after wearing `itemId` in `kind`, or taking that kind off
 * (null). The server stores the same change (services/flair/flair.ts).
 *
 * - A theme goes on over everything and comes off to what was there before.
 * - A piece worn while a theme is on goes on top of it.
 * - Taking such a piece off brings the theme's own back.
 */
export function wearFlair(
	equipped: FlairLoadout,
	kind: FlairKind,
	itemId: string | null
): FlairLoadout {
	if (kind === "theme") {
		return cleanLoadout({
			...equipped,
			theme: itemId ?? undefined,
			themeOver: undefined,
		});
	}
	if (equipped.theme === undefined || !isThemeCover(kind)) {
		return cleanLoadout({ ...equipped, [kind]: itemId ?? undefined });
	}
	const others = (equipped.themeOver ?? []).filter((k) => k !== kind);
	return cleanLoadout(
		itemId === null
			? { ...equipped, themeOver: others }
			: { ...equipped, [kind]: itemId, themeOver: [...others, kind] }
	);
}

/**
 * The player's own items that show now: what they wear without the pieces a
 * theme covers. A picker marks these as worn.
 */
export function shownFlair(equipped: FlairLoadout): FlairLoadout {
	const shown = { ...equipped };
	for (const kind of FLAIR_KINDS) {
		if (themeHides(equipped, kind)) {
			delete shown[kind];
		}
	}
	return shown;
}

/** True when nothing is equipped. */
export const isEmptyLoadout = (loadout: FlairLoadout | null | undefined) =>
	!loadout || FLAIR_KINDS.every((kind) => loadout[kind] === undefined);
