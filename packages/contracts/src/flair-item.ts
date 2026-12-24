// One flair item: its kind, its season and how it is built. The builder
// gives every item its source: a season item is a season reward, a medal is a
// legacy medal, an id in the earned table is earned, anything else is sold at
// its quality's price.
import type { FlairDrawing } from "./flair-drawing";
import type { FlairPiece } from "./flair-piece";
import {
	EARNED_SOURCES,
	type FlairSource,
	flairShopCents,
	themeBundleCents,
} from "./flair-source";
import type { ItemQuality } from "./items";
import { siteKindWords } from "./site-look-kinds";

export const FLAIR_KINDS = [
	"hat",
	"frame",
	"backdrop",
	"nameplate",
	"effect",
	"banner",
	"nameStyle",
	// A whole profile look: ./flair-themes.
	"theme",
	// A look of the whole website, for its wearer only: ./flair-site-themes.
	"siteTheme",
	"badge",
] as const;
export type FlairKind = (typeof FLAIR_KINDS)[number];

/**
 * Kinds that may be sold in the shop. A badge (a legacy medal, see
 * ./flair-legacy) is never sold, traded or listed: the server reads who
 * holds one from the legacy roster.
 */
export type SoldFlairKind = Exclude<FlairKind, "badge">;

export const isSoldFlairKind = (kind: FlairKind): kind is SoldFlairKind =>
	kind !== "badge";

export const SOLD_FLAIR_KINDS: readonly SoldFlairKind[] =
	FLAIR_KINDS.filter(isSoldFlairKind);

/**
 * True for a look other players can see. A site theme changes the website for
 * the player who wears it, and nobody else.
 */
export const isSeenByOthers = (kind: FlairKind): boolean =>
	kind !== "siteTheme";

/** One item of a kind, in plain words. */
export const FLAIR_KIND_LABEL: Record<FlairKind, string> = {
	...siteKindWords(SOLD_FLAIR_KINDS, "label"),
	badge: "Medal",
};

/** A whole kind, for filters and section titles. */
export const FLAIR_KIND_PLURAL: Record<FlairKind, string> = {
	...siteKindWords(SOLD_FLAIR_KINDS, "plural"),
	badge: "Medals",
};

/**
 * When and under which name a season item is given. `from` is the first
 * moment of the season and `until` the first moment after it, both UTC
 * milliseconds.
 */
export interface FlairSeason {
	from: number;
	/** Stable id, for example "christmas-2026". */
	id: string;
	/** Shown in place of a price, for example "Christmas 2026". */
	label: string;
	until: number;
}

export interface FlairItem {
	/** True when the art moves (on hover in lists, always on the profile). */
	animated: boolean;
	/** Set on a birthday hat: the year it is given on the player's birthday. Never sold. */
	birthday?: number;
	/** What it is, in a line. Most looks have theirs in ./flair-words. */
	blurb?: string;
	/** Set on a drawn look: its picture is a file of its own (#1837). */
	drawing?: FlairDrawing;
	/**
	 * Set on an event item: the event's name. Earned in that event only, never
	 * sold, and listed only to its owners.
	 */
	event?: string;
	id: string;
	kind: FlairKind;
	name: string;
	/** Set on a look a player designed (#1630): the whole design (./flair-piece). */
	piece?: FlairPiece;
	/** Item quality colour of the tile (the site's item scale). */
	quality: ItemQuality;
	/** Set on a season item: earned with the season's contracts, never sold. */
	season?: FlairSeason;
	/** How a player gets it (shop, play time, battle pass, ...). */
	source: FlairSource;
}

/** How an item built by `flairItem` is got (see the file header). */
const sourceOf = (
	kind: FlairKind,
	id: string,
	quality: ItemQuality,
	season: FlairSeason | undefined,
	event: string | undefined
): FlairSource => {
	if (event) {
		return { kind: "event", label: event };
	}
	if (season) {
		return { kind: "season", label: season.label };
	}
	if (!isSoldFlairKind(kind)) {
		return { kind: "legacy" };
	}
	if (kind === "siteTheme") {
		// A whole look, so it costs what the whole set of a profile theme costs.
		return { cents: themeBundleCents(quality), kind: "shop" };
	}
	return EARNED_SOURCES[id] ?? { cents: flairShopCents(quality), kind: "shop" };
};

/** Build one catalogue entry (used by the item lists only). */
export const flairItem = (
	kind: FlairKind,
	id: string,
	name: string,
	/** Null when its words are in ./flair-words, so that every page is lighter. */
	blurb: string | null = null,
	{
		animated = false,
		event,
		quality = "Common",
		season,
	}: {
		animated?: boolean;
		event?: string;
		quality?: ItemQuality;
		season?: FlairSeason;
	} = {}
): FlairItem => ({
	animated,
	...(blurb === null ? {} : { blurb }),
	...(event ? { event } : {}),
	id,
	kind,
	name,
	quality,
	...(season ? { season } : {}),
	source: sourceOf(kind, id, quality, season, event),
});

/**
 * The drawn looks of one kind (#1837), from rows of id, name, quality, moving
 * layers and a nameplate's tone. A look with a moving layer is animated. Their
 * words are in ./flair-words, so a page that only draws them stays light.
 */
export const drawnFlair = (
	kind: FlairKind,
	rows: readonly (readonly [
		id: string,
		name: string,
		quality: ItemQuality,
		layers?: FlairDrawing["layers"],
		tone?: string,
	])[]
): FlairItem[] =>
	rows.map(([id, name, quality, layers = [], tone]) => ({
		animated: layers.length > 0,
		drawing: { layers, ...(tone ? { tone } : {}) },
		id,
		kind,
		name,
		quality,
		source: sourceOf(kind, id, quality, undefined, undefined),
	}));

/**
 * Christmas 2026: 1 Dec 2026 00:00 UTC up to (not including) 28 Feb 2027
 * 23:59 SGT (15:59 UTC). It ran to 16 Jan 2027 until Jia Wei extended every
 * running event to the end of February (#872). The stored copies (the
 * Smissmas pack's `expiresAt`, the advent calendar's `closesAt`) are moved
 * on /admin/event-dates; this one is the catalogue's own window.
 */
export const CHRISTMAS_2026: FlairSeason = {
	from: Date.UTC(2026, 11, 1),
	id: "christmas-2026",
	label: "Christmas 2026",
	until: Date.UTC(2027, 1, 28, 15, 59),
};
