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
import { SITE_WARDROBE_IDS } from "./site-wardrobe-ids";
import { tf2Wardrobe } from "./wardrobe-tf2";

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

/** The ids of a theme's five pieces (#1850), in the order they got numbers. */
const themePieces = (theme: string): string[] =>
	["frame", "backdrop", "plate", "banner", "name"].map(
		(piece) => `${piece}-theme-${theme}`
	);

/** A living theme (#1836): its bundle first, then its five pieces. */
const livingTheme = (theme: string): string[] => [
	`theme-${theme}`,
	...themePieces(theme),
];

/**
 * Every Flair item, sold or earned; only the medals are none. A legacy id is a
 * place in this list: new items go at the end, and nothing is ever moved or
 * taken out.
 */
export const SITE_FLAIR_IDS: readonly string[] = [
	"hat-party",
	"hat-beanie",
	"hat-cap",
	"hat-bowler",
	"hat-fedora",
	"hat-bucket",
	"hat-beret",
	"hat-headphones",
	"hat-cone",
	"hat-toque",
	"hat-fez",
	"hat-sombrero",
	"hat-cat-ears",
	"hat-stockpot",
	"hat-witch",
	"hat-top-hat",
	"frame-ring",
	"frame-double",
	"backdrop-dusk",
	"backdrop-mint",
	"backdrop-ember",
	"backdrop-night",
	"backdrop-woodland",
	"backdrop-dune",
	"backdrop-pixel",
	"backdrop-tiger",
	"backdrop-contour",
	"backdrop-big-cat",
	"backdrop-carbon",
	"backdrop-crate",
	"backdrop-bullseye",
	"backdrop-hazard",
	"backdrop-comic",
	"backdrop-checker",
	"backdrop-camo",
	"backdrop-badlands",
	"backdrop-sunburst",
	"backdrop-coldfront",
	"backdrop-stage",
	"backdrop-australium",
	"plate-slate",
	"plate-dusk",
	"plate-mint",
	"effect-sparkle",
	"effect-confetti",
	"effect-fireflies",
	"effect-hearts",
	"effect-bubbles",
	"banner-dusk",
	"banner-sea",
	"banner-sunset",
	"banner-dots",
	"banner-stripes",
	"name-sunrise",
	"name-display",
	"name-mono",
	"hat-santa-2026",
	"theme-badlands",
	"theme-blueprint",
	"theme-coldfront",
	"theme-mvm",
	"theme-halloween",
	"theme-vault",
	"theme-titan",
	"theme-midnight",
	"hat-sprout",
	"frame-dashed",
	"hat-ushanka",
	"backdrop-spectrum",
	"effect-embers",
	"hat-tricorne",
	"backdrop-folded-steel",
	"banner-spectrum",
	"hat-wizard",
	"name-shine",
	"hat-hard-hat",
	"frame-ember",
	"hat-field-helmet",
	"backdrop-hex",
	"plate-scan",
	"hat-bearskin",
	"backdrop-circuit",
	"effect-snow",
	"effect-shooting-stars",
	"hat-propeller",
	"backdrop-caution",
	"backdrop-rivals",
	"backdrop-flames",
	"hat-head-mirror",
	"hat-halo",
	"hat-foil-hat",
	"frame-laurel",
	"hat-mortarboard",
	"effect-storm",
	"name-spectrum",
	"plate-spectrum",
	"hat-crown",
	"name-glow",
	"hat-pith-helmet",
	"backdrop-blueprint",
	"plate-grid",
	"hat-antlers",
	"banner-searchlights",
	"frame-spectrum",
	"effect-aurora",
	"hat-horned-helm",
	"hat-birthday-2026",
	"hat-birthday-2027",
	"hat-birthday-2028",
	"hat-birthday-2029",
	"hat-birthday-2030",
	"banner-legend-1",
	"banner-legend-2",
	"banner-legend-3",
	"banner-legend-4",
	"banner-legend-5",
	"banner-legend-6",
	"banner-legend-7",
	"banner-legend-crest",
	"hat-titan-2027",
	"hat-titan-2028",
	"hat-titan-2029",
	"hat-titan-2030",
	"theme-doomsday",
	// Drawn looks (#1837).
	"frame-sniper-jar",
	"frame-2fort",
	"frame-viaduct",
	"frame-scout",
	"frame-pan",
	"frame-spy",
	"frame-harvest",
	"frame-dustbowl",
	"frame-degroot",
	"frame-sandvich",
	"frame-pyroland",
	"frame-saxton",
	"frame-badwater",
	"frame-soldier",
	"frame-manor",
	"frame-medic",
	"frame-hydro",
	"frame-afk",
	"frame-gravel-pit",
	"frame-hats",
	"frame-overtime",
	"frame-demoman",
	"frame-minigun",
	"frame-engineer",
	"plate-dustbowl",
	"plate-sandvich",
	"plate-sniper",
	"plate-medic-call",
	"plate-scout",
	"plate-demoman",
	"plate-2fort",
	"plate-gravelpit",
	"plate-crate",
	"plate-degroot",
	"plate-hats",
	"plate-upward",
	"plate-badwater",
	"plate-harvest",
	"plate-viaduct",
	"plate-spycrab",
	"plate-pyro",
	"plate-soldier",
	"plate-engineer",
	"plate-manor",
	"plate-medic",
	"plate-teleporter",
	"plate-australium",
	"plate-robots",
	// The pieces of every theme (#1850).
	...themePieces("badlands"),
	...themePieces("blueprint"),
	...themePieces("coldfront"),
	...themePieces("mvm"),
	...themePieces("halloween"),
	...themePieces("vault"),
	...themePieces("titan"),
	...themePieces("midnight"),
	...themePieces("doomsday"),
	// The first two site themes (#1784); the next one goes at the end.
	"site-mann-co",
	"site-drawing-board",
	// Drawn banners, name styles and effects (#1837, #1819).
	"banner-2fort",
	"banner-dustbowl",
	"banner-scout",
	"banner-crate",
	"banner-saxton",
	"banner-medic",
	"banner-degroot",
	"banner-upward",
	"banner-sandvich",
	"banner-hats",
	"banner-gravel-pit",
	"banner-demoman",
	"banner-badwater",
	"banner-sawmill",
	"banner-hydro",
	"banner-spy",
	"banner-soldier",
	"banner-sniper",
	"banner-manor",
	"banner-harvest",
	"banner-viaduct",
	"banner-pyro",
	"banner-conga",
	"banner-engineer",
	"banner-robots",
	"name-soldier",
	"name-demoman",
	"name-sniper-jar",
	"name-saxton",
	"name-missing-texture",
	"name-engineer",
	"name-2fort",
	"name-viaduct",
	"name-degroot",
	"name-badwater",
	"name-pyroland",
	"name-scout",
	"name-medic",
	"name-upward",
	"name-manor",
	"name-spy",
	"name-robots",
	"name-australium",
	"effect-soldier",
	"effect-medic",
	"effect-duck",
	"effect-mackerel",
	"effect-tumbleweed",
	"effect-scout",
	"effect-demoman",
	"effect-spy",
	"effect-sandvich",
	"effect-teleporter",
	"effect-engineer",
	"effect-upward",
	"effect-pyro",
	"effect-manor",
	"effect-smissmas",
	"effect-degroot",
	"effect-robots",
	"effect-saucer",
	"effect-2fort",
	"effect-crate",
	// More site themes (#1784).
	"site-scream-fortress",
	"site-australium",
	"site-saturnrise",
	// The living themes and their pieces (#1836); the next theme goes at the end.
	...livingTheme("badwater-sundown"),
	...livingTheme("egypt-sandstorm"),
	...livingTheme("smissmas-eve"),
	...livingTheme("skull-island"),
	...livingTheme("carrier-down"),
	...livingTheme("space-base"),
	...livingTheme("hydro"),
	...livingTheme("sawmill"),
	...livingTheme("mannhattan-siege"),
	...livingTheme("gray-mann-factory"),
	...livingTheme("dovecote-surgery"),
	...livingTheme("mann-co-warehouse"),
	...Array.from({ length: 10 }, (_, i) => `hat-sleigh-${2026 + i}`),
];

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
