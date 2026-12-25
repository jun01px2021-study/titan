// Site items (#933, #1335, #438): the looks a player wears on the website, as
// ordinary items. Every Flair item but a medal (./flair-catalog) and every
// Wardrobe cosmetic (./wardrobe-catalog) has one store item. One with a price
// is sold in the item shop; an earned one (battle pass, achievement, season,
// birthday, event) is never sold. The server adds them to the catalogue
// (apps/server/src/services/inventory/site-items.ts), and holding a copy is
// what lets a player wear it. This file only ties the two together, without
// either catalogue, so any client bundle can read it.
//
// A look a player designed (#1630) is an item too once staff accept it. It is in
// no list and has no legacy id: its Flair id says the whole look, and only the
// shape of that id is known here (./flair-piece-id). The same goes for a TF2
// effect or pose of the Wardrobe (./wardrobe-tf2).
import { isMadePieceId, madePrefix, PIECE_KINDS } from "./flair-piece-id";
import { SITE_FLAIR_IDS } from "./site-flair-ids";
import { SITE_WARDROBE_IDS } from "./site-wardrobe-ids";
import { tf2Wardrobe } from "./wardrobe-tf2";

export { SITE_FLAIR_IDS } from "./site-flair-ids";
export { SITE_WARDROBE_IDS } from "./site-wardrobe-ids";

/** The stored item type, a shop category of its own. */
export const SITE_ITEM_TYPE = "Site Look";

/** The stored item type of a whole profile look (#1616). */
export const SITE_THEME_TYPE = "Profile Theme";

/** The stored item type of a look of the whole website (#1784). */
export const WEBSITE_THEME_TYPE = "Site Theme";

/**
 * Every stored type worn on the website (#1781). The shop lists them all in
 * its Site Look category, one chip per kind, and none has a level. A new one
 * goes here.
 */
export const SITE_LOOK_TYPES: readonly string[] = [
	SITE_ITEM_TYPE,
	SITE_THEME_TYPE,
	WEBSITE_THEME_TYPE,
];

/** Whether an item of this stored type is worn on the website. */
export const isSiteLookType = (type: string | null | undefined): boolean =>
	typeof type === "string" && SITE_LOOK_TYPES.includes(type);

/**
 * The kinds of both catalogues, as the shop's API takes them. Their names and
 * the order the site lists them in: ./site-look-kinds.
 */
export const SITE_ITEM_KINDS = [
	"hat",
	"frame",
	"backdrop",
	"nameplate",
	"effect",
	"banner",
	"nameStyle",
	"theme",
	"siteTheme",
	"stance",
	"taunt",
	"avatar",
	"unusual",
] as const;
export type SiteItemKind = (typeof SITE_ITEM_KINDS)[number];

export type SiteItemSource = "flair" | "wardrobe";

export interface SiteItemRef {
	/** Its id in its own catalogue ("hat-party", "taunt-kazotsky"). */
	id: string;
	source: SiteItemSource;
}

interface LegacyIdBlock {
	first: number;
	size: number;
}

/**
 * The legacy ids of each list, block after block (#1850). The first blocks lie
 * between other released items (the death ragdolls start at 4560), so a list
 * that has filled its first block goes on in its second. A block never moves
 * or changes its size: that would renumber items players already hold.
 */
const SITE_LEGACY_ID_BLOCKS: Readonly<
	Record<SiteItemSource, readonly LegacyIdBlock[]>
> = {
	flair: [
		{ first: 4300, size: 200 },
		{ first: 10_000, size: 2000 },
	],
	wardrobe: [
		{ first: 4500, size: 60 },
		{ first: 12_000, size: 2000 },
	],
};

/** The legacy id at a place in a list, or null past its last block. */
export function siteLegacyIdAt(
	source: SiteItemSource,
	index: number
): number | null {
	let left = index;
	for (const { first, size } of SITE_LEGACY_ID_BLOCKS[source]) {
		if (left < size) {
			return left < 0 ? null : first + left;
		}
		left -= size;
	}
	return null;
}

/** The place in a list a legacy id stands for, or null outside its blocks. */
export function siteLegacyIdIndex(
	source: SiteItemSource,
	legacyId: number
): number | null {
	let before = 0;
	for (const { first, size } of SITE_LEGACY_ID_BLOCKS[source]) {
		if (legacyId >= first && legacyId < first + size) {
			return before + legacyId - first;
		}
		before += size;
	}
	return null;
}

/** Start of the store item's function; its catalogue id follows. */
const FUNCTION_PREFIX: Readonly<Record<SiteItemSource, string>> = {
	flair: "Site_Flair:",
	wardrobe: "Site_Wardrobe:",
};

const SOURCES: readonly SiteItemSource[] = ["flair", "wardrobe"];

/** Every id of one catalogue that has a store item. */
export const siteItemIds = (source: SiteItemSource): readonly string[] =>
	source === "flair" ? SITE_FLAIR_IDS : SITE_WARDROBE_IDS;

/** The store item's legacy id, or null when the look has no store item. */
export function siteItemLegacyId({ id, source }: SiteItemRef): number | null {
	return siteLegacyIdAt(source, siteItemIds(source).indexOf(id));
}

/** The site item a store item's legacy id stands for, if any. */
export function siteItemOfLegacyId(
	legacyId: number | null | undefined
): SiteItemRef | null {
	if (typeof legacyId !== "number") {
		return null;
	}
	for (const source of SOURCES) {
		const index = siteLegacyIdIndex(source, legacyId);
		const id = index === null ? undefined : siteItemIds(source)[index];
		if (id) {
			return { id, source };
		}
	}
	return null;
}

/** The store item's function: "Site_Flair:hat-party". */
export const siteItemFunction = ({ id, source }: SiteItemRef): string =>
	`${FUNCTION_PREFIX[source]}${id}`;

/** The function of a TF2 look (./wardrobe-tf2), and of no item sold before. */
export const TF2_WARDROBE_FUNCTION =
	/^Site_Wardrobe:(?:unusual-\d|taunt-\d|stance-[a-z])/;

/** What the function of every accepted Workshop look of `kind` starts with. */
export function madeFunctionPrefix(kind: SiteItemKind): string | null {
	const made = PIECE_KINDS.find((one) => one === kind);
	return made ? `${FUNCTION_PREFIX.flair}${madePrefix(made)}` : null;
}

const FLAIR_PICTURE = "/site-look/";

/**
 * The stored picture of a Flair item: a name, not a file. The website draws
 * the look itself wherever this picture is shown (ItemImg).
 */
export const siteFlairImage = (id: string): string => `${FLAIR_PICTURE}${id}`;

/** The Flair item a stored picture names, if it is one of these. */
export function siteFlairOfImage(
	image: string | null | undefined
): string | null {
	const at = image?.lastIndexOf(FLAIR_PICTURE) ?? -1;
	if (!image || at < 0) {
		return null;
	}
	const id = image.slice(at + FLAIR_PICTURE.length);
	return SITE_FLAIR_IDS.includes(id) || isMadePieceId(id) ? id : null;
}

/** The site item a store item's function names, if any. */
export function siteItemOfFunction(
	fn: string | null | undefined
): SiteItemRef | null {
	for (const source of SOURCES) {
		const prefix = FUNCTION_PREFIX[source];
		if (fn?.startsWith(prefix)) {
			const id = fn.slice(prefix.length);
			const known =
				siteItemIds(source).includes(id) ||
				(source === "flair" ? isMadePieceId(id) : tf2Wardrobe(id) !== null);
			return known ? { id, source } : null;
		}
	}
	return null;
}
