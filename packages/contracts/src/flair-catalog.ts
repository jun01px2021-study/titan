// The flair catalogue without zod, for client bundles
// (`@hype/contracts/flair` re-exports it next to its schemas).
//
// Flair is the profile cosmetics a player wears on the site: an avatar hat,
// an avatar frame, an avatar backdrop, a nameplate behind the name in lists, a
// profile effect, a profile banner, a name style and a medal next to the name.
// A profile theme (./flair-themes) is the page itself: a scene, colours and a
// moving effect. Its matching pieces are items like any other. A site theme
// (./flair-site-themes) changes the whole website, for its wearer only.
// Art is drawn in CSS and inline SVG by the web app
// (apps/web/src/components/flair), or is a picture of its own per item (the
// drawn looks, ./flair-drawing); this list holds ids, names and how to get
// each one (`source`). Some items are sold for credits in the shop; the rest
// are earned: by battle pass levels, achievements and contracts, by a season's
// campaign contract, on a birthday, or from the legacy roster.
//
// A season item is not sold or given away: it is the reward of that season's
// challenge pack (#1751, apps/server/src/services/challenges/season-pack.ts),
// never of a count of contracts turned in. It is earned while the season is
// open, and it is kept afterwards.
//
// A medal (kind `badge`) is not sold either: it is a legacy medal of a Titan 2
// player, read from the legacy roster (./flair-legacy). Birthday hats:
// ./flair-birthday; event items: Titan birthday hats (./flair-titan-birthday) and
// the caps of Smissmas Sleigh Run (./flair-sleigh).
//
// Split by responsibility: ./flair-source (how an item is got, prices, the
// earned table), ./flair-item (kinds, seasons, the item builder),
// ./flair-items-avatar and ./flair-items-profile (the lists), ./flair-drawn-*
// (the drawn looks, their words in ./flair-words), ./flair-legacy
// (the medals' rules). A look a player designed (#1630) is in no list: its id
// says the whole look (./flair-piece). This file joins them and answers
// lookups; import from here.
import { BIRTHDAY_FLAIR } from "./flair-birthday";
import { DRAWN_BANNERS } from "./flair-drawn-banners";
import { DRAWN_EFFECTS } from "./flair-drawn-effects";
import { DRAWN_FRAMES } from "./flair-drawn-frames";
import { DRAWN_NAMES } from "./flair-drawn-names";
import { DRAWN_PLATES } from "./flair-drawn-plates";
import {
	FLAIR_KINDS,
	type FlairItem,
	type FlairKind,
	isSeenByOthers,
} from "./flair-item";
import { AVATAR_FLAIR } from "./flair-items-avatar";
import { PROFILE_FLAIR } from "./flair-items-profile";
import { cleanBadgeYear, LEGACY_BADGE_TITAN2 } from "./flair-legacy";
import { pieceItem } from "./flair-piece";
import { isOwnPieceId, PIECE_ID_MAX } from "./flair-piece-id";
import { SITE_THEME_FLAIR } from "./flair-site-themes";
import { SLEIGH_HAT_FLAIR } from "./flair-sleigh";
import type { FlairSourceKind } from "./flair-source";
import {
	COMING_FLAIR,
	isThemeCover,
	THEME_FLAIR,
	THEME_PIECE_FLAIR,
} from "./flair-themes";
import { TITAN_BIRTHDAY_FLAIR } from "./flair-titan-birthday";
import { OWN_SITE_THEME_ITEM } from "./site-themes";
import { cleanOwnTheme, OWN_THEME_ID, type OwnTheme } from "./theme-look";

export * from "./flair-item";
export * from "./flair-legacy";
export * from "./flair-site-themes";
export * from "./flair-source";
export * from "./flair-themes";

export const FLAIR: readonly FlairItem[] = [
	...AVATAR_FLAIR,
	...PROFILE_FLAIR,
	...DRAWN_FRAMES,
	...DRAWN_PLATES,
	...DRAWN_BANNERS,
	...DRAWN_NAMES,
	...DRAWN_EFFECTS,
	...BIRTHDAY_FLAIR,
	...TITAN_BIRTHDAY_FLAIR,
	...SLEIGH_HAT_FLAIR,
	...THEME_FLAIR,
	...THEME_PIECE_FLAIR,
	...SITE_THEME_FLAIR,
];

/** Longest item id (request validation). */
export const FLAIR_ITEM_ID_MAX = PIECE_ID_MAX;

/**
 * What a player wears: one item id per kind, or none. `badgeYear` is the
 * year on a worn Titan 2 Legacy medal; only the server writes it, from the
 * legacy roster, and it is dropped with any other badge.
 *
 * A worn `theme` shows its own look for every kind it covers (`themeCovers`),
 * over what the player wore before. That stays stored, so it is back when the
 * theme goes. `themeOver` names the covered kinds the player swapped after
 * putting the theme on: their own piece shows there.
 *
 * A shop theme covers the effect only: its other pieces are items, worn in
 * their own slots (#1850). A Titan+ member's own theme (#1783) sits in the
 * same slot under OWN_THEME_ID, with the whole design in `own`
 * (./theme-look), and covers every kind a design dresses.
 *
 * The same member may wear a design on the whole website (#1947): the site
 * theme slot then holds OWN_SITE_THEME_ITEM and `siteOwn` the design, which may
 * be another one than `own`. Only the member themselves is sent it.
 *
 * `unusual` is the Unusual effect over the avatar (#1897). It is an item of
 * the Wardrobe (./wardrobe-catalog) and stored there; the server adds it to
 * what it sends, so every avatar with a frame gets the effect too.
 */
export type FlairLoadout = Partial<Record<FlairKind, string>> & {
	badgeYear?: number;
	own?: OwnTheme;
	siteOwn?: OwnTheme;
	themeOver?: FlairKind[];
	unusual?: string;
};

/** The id of an Unusual effect. Which ones exist is the Wardrobe's to say. */
const UNUSUAL_ID = /^unusual-[a-z0-9-]{1,56}$/;

// A theme that is not out yet can be drawn, but is in no list (./flair-themes).
const BY_ID = new Map([...FLAIR, ...COMING_FLAIR].map((i) => [i.id, i]));

/** The catalogue entry for `id`, or the look a player designed, if any. */
export const findFlairItem = (id: string): FlairItem | undefined =>
	BY_ID.get(id) ?? pieceItem(id);

/** True for an item of `kind` a theme can use: no design of the player's own. */
export const isKnownPiece = (kind: FlairKind, id: string): boolean =>
	!isOwnPieceId(id) && findFlairItem(id)?.kind === kind;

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
 * True only for a shop item and an accepted Workshop look: the ones that may
 * ever be traded, listed on the Marketplace or refunded for credits. Earned and
 * season items can be farmed (kills with a second account), so letting them turn
 * into credits would make farming pay; medals and birthday hats are never
 * sold. Every trade, listing or refund path must ask this first (Security
 * review of Flair sources, 30 Nov 2026).
 */
export const flairTradeable = (i: Pick<FlairItem, "source">): boolean =>
	i.source.kind === "shop" || (i.source.kind === "workshop" && i.source.made);

/** Items of one source, in catalogue order. */
export const flairOfSource = (kind: FlairSourceKind): FlairItem[] =>
	FLAIR.filter((i) => i.source.kind === kind);

/** Whether the worn theme dresses `kind`: see FlairLoadout. */
export const themeCovers = (theme: string, kind: FlairKind): boolean =>
	theme === OWN_THEME_ID ? isThemeCover(kind) : kind === "effect";

/** The kinds swapped over a worn theme: covered, and with a piece of their own. */
function cleanOver(raw: unknown, worn: FlairLoadout): FlairKind[] | undefined {
	const { theme } = worn;
	if (!(theme && Array.isArray(raw))) {
		return;
	}
	const sent: unknown[] = raw;
	const over = FLAIR_KINDS.filter(
		(kind) => sent.includes(kind) && themeCovers(theme, kind) && worn[kind]
	);
	return over.length > 0 ? over : undefined;
}

/**
 * A stored or sent loadout cleaned to known ids of the right kind. Anything
 * else (an id that left the catalogue, a hat id in the frame slot, a non
 * string) is dropped, so the clients only ever draw known art. `badgeYear`
 * stays only next to a worn Titan 2 Legacy medal and only as a real year;
 * `themeOver` only next to a worn theme, for kinds with a piece of their own;
 * `own` only with OWN_THEME_ID in the theme slot, and that id only with it;
 * `siteOwn` and OWN_SITE_THEME_ITEM in the site theme slot the same way.
 * `unusual` stays when it has the shape of such an id.
 */
export function cleanLoadout(raw: unknown): FlairLoadout {
	const out: FlairLoadout = {};
	if (!raw || typeof raw !== "object") {
		return out;
	}
	const record = raw as Record<string, unknown>;
	for (const kind of FLAIR_KINDS) {
		const id = record[kind];
		if (typeof id === "string" && findFlairItem(id)?.kind === kind) {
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
	const siteOwn =
		record.siteTheme === OWN_SITE_THEME_ITEM
			? cleanOwnTheme(record.siteOwn, isKnownPiece)
			: undefined;
	if (siteOwn) {
		out.siteOwn = siteOwn;
		out.siteTheme = OWN_SITE_THEME_ITEM;
	}
	const over = cleanOver(record.themeOver, out);
	if (over) {
		out.themeOver = over;
	}
	const { unusual } = record;
	if (typeof unusual === "string" && UNUSUAL_ID.test(unusual)) {
		out.unusual = unusual;
	}
	return out;
}

/** True when a worn theme shows its own look in place of the player's piece. */
export const themeHides = (
	loadout: FlairLoadout | null | undefined,
	kind: FlairKind
): boolean =>
	loadout?.theme !== undefined &&
	themeCovers(loadout.theme, kind) &&
	!loadout.themeOver?.includes(kind);

/**
 * The loadout after wearing `itemId` in `kind`, or taking that kind off
 * (null). The server stores the same change (services/flair/flair.ts).
 *
 * - A theme goes on over what it covers and comes off to what was there before.
 * - A piece of a covered kind worn while a theme is on goes on top of it.
 * - Taking such a piece off brings the theme's own look back.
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
	if (equipped.theme === undefined || !themeCovers(equipped.theme, kind)) {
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

/** The order a set goes on: its theme first, so its pieces land on top. */
const byThemeFirst = (a: FlairItem, b: FlairItem): number =>
	Number(b.kind === "theme") - Number(a.kind === "theme");

/** The known items among `ids`, in the order they go on. */
export const flairSet = (ids: readonly string[]): FlairItem[] =>
	ids
		.map(findFlairItem)
		.filter((item) => item !== undefined)
		.sort(byThemeFirst);

/** The loadout after wearing every item of a set at once (#1850). */
export const wearFlairSet = (
	equipped: FlairLoadout,
	ids: readonly string[]
): FlairLoadout =>
	flairSet(ids).reduce(
		(worn, { id, kind }) => wearFlair(worn, kind, id),
		equipped
	);

/** True when every item of a set shows on the profile. */
export function wearsFlairSet(
	equipped: FlairLoadout,
	ids: readonly string[]
): boolean {
	const set = flairSet(ids);
	const shown = shownFlair(equipped);
	return set.length > 0 && set.every(({ id, kind }) => shown[kind] === id);
}

/** The loadout without the items of a set; anything else worn stays on. */
export const takeOffFlairSet = (
	equipped: FlairLoadout,
	ids: readonly string[]
): FlairLoadout =>
	flairSet(ids).reduce(
		(worn, { id, kind }) =>
			worn[kind] === id ? wearFlair(worn, kind, null) : worn,
		equipped
	);

/** True when nothing is worn that other players can see. */
export const isEmptyLoadout = (loadout: FlairLoadout | null | undefined) =>
	!(
		loadout &&
		(loadout.unusual !== undefined ||
			FLAIR_KINDS.some(
				(kind) => isSeenByOthers(kind) && loadout[kind] !== undefined
			))
	);
