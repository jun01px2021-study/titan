// Item presentation helpers shared by the server, web and native clients.
// Mirrors legacy ItemImage(): every API returns the resolved URL, and clients
// may call this again safely (it is idempotent on its own output).

import { wardrobeArt } from "./wardrobe-art";

/**
 * The default picture (titan#2021): of an item without one, and of one whose
 * picture does not load. The same everywhere on the site.
 */
export const ITEM_IMAGE_UNKNOWN = "/art/items/no-picture.webp";
/**
 * What an item without a picture has stored: the default picture, or the "?"
 * of the old site. Empty and unset count too; look for those yourself.
 */
export const NO_ITEM_PICTURE =
	/^\/*(?:art\/items\/no-picture\.webp|(?:assets\/)?images\/items\/unknown\.(?:png|gif))$/i;
/** Image for the "random from favourites" loadout entry (legacy 'random'). */
export const ITEM_IMAGE_RANDOM = "/assets/images/items/random.png";

const ABSOLUTE_HTTP_RE = /^https?:\/\//i;
const LEADING_SLASHES_RE = /^\/+/;
const ASSETS_PREFIX = "assets/";
/** titan's own item art, served by the website from `public/art`. */
const ART_PREFIX = "art/";
/** The Wardrobe's pictures (./site-items), from `public/wardrobe`. */
const WARDROBE_PREFIX = "wardrobe/";
/** Names a look the website draws itself (./site-items). */
const SITE_LOOK_PREFIX = "site-look/";
const SITE_PREFIXES = [ART_PREFIX, WARDROBE_PREFIX, SITE_LOOK_PREFIX];

/**
 * Legacy pictures that titan has redrawn, by legacy path (without
 * `assets/`). The catalogue keeps the old path; every client (web, Discord
 * bot, coinflip, casino) gets the new art through this resolver.
 */
const REDRAWN_ITEM_ART: Readonly<Record<string, string>> = {
	// Juggernaut Disc (titan#946), apps/web/scripts/item-art.
	"images/items/consumables/juggernaut.png": "/art/items/juggernaut-disc.webp",
	// The "?" of the old site for an item without a picture.
	"images/items/unknown.gif": ITEM_IMAGE_UNKNOWN,
	"images/items/unknown.png": ITEM_IMAGE_UNKNOWN,
};

/**
 * Legacy asset path → site URL.
 * - empty → the default picture, `random` → random.png
 * - `http(s)://…` is kept as-is
 * - anything else is served from `/assets/` (leading slashes stripped, so a
 *   protocol-relative `//host/x` can never escape the asset origin)
 * - an already-resolved `/assets/…` URL is returned unchanged
 * - a redrawn legacy picture (REDRAWN_ITEM_ART) gives its new `/art/…`
 *   URL, and `/art/…`, `/wardrobe/…` and `/site-look/…` URLs stay
 */
export function itemImageUrl(image: string | null | undefined): string {
	if (!image) {
		return ITEM_IMAGE_UNKNOWN;
	}
	if (image === "random") {
		return ITEM_IMAGE_RANDOM;
	}
	if (ABSOLUTE_HTTP_RE.test(image)) {
		return image;
	}
	const path = image.replace(LEADING_SLASHES_RE, "");
	if (!path) {
		return ITEM_IMAGE_UNKNOWN;
	}
	const legacy = path.startsWith(ASSETS_PREFIX)
		? path.slice(ASSETS_PREFIX.length)
		: path;
	const redrawn = REDRAWN_ITEM_ART[legacy];
	if (redrawn) {
		return redrawn;
	}
	// The catalogue keeps the plain path; the address says which drawing.
	if (path.startsWith(WARDROBE_PREFIX) && !path.includes("?")) {
		return wardrobeArt(path.slice(WARDROBE_PREFIX.length));
	}
	if (SITE_PREFIXES.some((prefix) => path.startsWith(prefix))) {
		return `/${path}`;
	}
	return path.startsWith(ASSETS_PREFIX)
		? `/${path}`
		: `/${ASSETS_PREFIX}${path}`;
}

/**
 * Item rarities in ascending order (legacy `item_quality`). The one list of
 * qualities: every other list (server, web, game contract, plugin colour
 * tables, docs) is pinned to it by apps/server/src/quality-lists.test.ts.
 * Holy, Divine and Grand are the crafted rarities of Chemistry Sets; they sit
 * just below Sacred, the fourth and highest crafted rarity.
 */
export const ITEM_QUALITIES = [
	"Common",
	"Uncommon",
	"Rare",
	"Epic",
	"Legendary",
	"Mythic",
	"Holy",
	"Divine",
	"Grand",
	"Sacred",
	"Exotic",
	"Corrupted",
	"Lost",
	"Iconic",
	"Titanium",
] as const;
export type ItemQuality = (typeof ITEM_QUALITIES)[number];

/**
 * Rarities a Chemistry Set crafts, least to most rare. A crafted copy is a
 * rarity variant of its base item (`parentId`). Sacred also exists as an
 * ordinary quality of standalone items; a Sacred variant is the same rarity
 * however it was made.
 */
export const CRAFTED_QUALITIES = ["Holy", "Divine", "Grand", "Sacred"] as const;
export type CraftedQuality = (typeof CRAFTED_QUALITIES)[number];

/** Qualities that only exist as crafted variants (never sold, never dropped). */
export const CRAFTED_ONLY_QUALITIES = ["Holy", "Divine", "Grand"] as const;

/** Staff-granted variant quality (titanium.php): never sold, never dropped. */
export const STAFF_QUALITIES = ["Titanium"] as const;

/**
 * Items tied to one moment that will not come back (#299), such as the prize
 * of a hunt or a finished art piece: never sold, never dropped. Only a feature
 * of the site or staff can give one. Its owner can trade it like any other
 * item, unless the item itself says no.
 */
export const MOMENT_QUALITIES = ["Iconic"] as const;

/** Qualities no drop pool or shop listing may ever hold (by quality alone). */
export const NEVER_DROPPED_QUALITIES = [
	...STAFF_QUALITIES,
	...MOMENT_QUALITIES,
	...CRAFTED_ONLY_QUALITIES,
] as const;

/** Rarity colours, keyed by quality (legacy GetRarityRGB() for the old ones). */
export const QUALITY_RGB: Record<ItemQuality, string> = {
	Common: "rgb(126 126 126)",
	Corrupted: "rgb(122 21 21)",
	Divine: "rgb(108 112 232)",
	Epic: "rgb(172 0 230)",
	Exotic: "rgb(146 27 84)",
	Grand: "rgb(230 110 50)",
	Holy: "rgb(26 166 145)",
	Iconic: "rgb(255 79 154)",
	Legendary: "rgb(219 158 28)",
	Lost: "rgb(11 178 212)",
	Mythic: "rgb(255 215 0)",
	Rare: "rgb(0 142 193)",
	Sacred: "rgb(200 135 236)",
	Titanium: "rgb(235 75 75)",
	Uncommon: "rgb(0 170 76)",
};

const RGB_PARTS = /\d+/g;

/** "rgb(26 166 145)" → "1AA691" (SourcePawn colour tables, chat colour codes). */
export function qualityHex(quality: ItemQuality): string {
	return (QUALITY_RGB[quality].match(RGB_PARTS) ?? [])
		.map((n) => Number(n).toString(16).padStart(2, "0"))
		.join("")
		.toUpperCase();
}

/** Whether a quality is one of the Chemistry Set rarities. */
export const isCraftedQuality = (
	quality: string | null | undefined
): quality is CraftedQuality =>
	(CRAFTED_QUALITIES as readonly string[]).includes(quality ?? "");

const QUALITY_BY_LOWER = new Map<string, ItemQuality>(
	ITEM_QUALITIES.map((q) => [q.toLowerCase(), q])
);

/** Canonical quality name (case-insensitive), or null when unknown. */
export const normalizeQuality = (
	quality: string | null | undefined
): ItemQuality | null =>
	QUALITY_BY_LOWER.get((quality ?? "").toLowerCase()) ?? null;

/**
 * An item's name after its quality, as sentences say it ("Mythic Hat"). A name
 * that starts with the quality already has it: "Mythic Pet Egg" stays so.
 */
export const qualifiedName = (
	quality: string | null | undefined,
	name: string
): string => {
	const word = (quality ?? "").trim();
	return word && !`${name} `.toLowerCase().startsWith(`${word.toLowerCase()} `)
		? `${word} ${name}`
		: name;
};

/** Rarity colour for any quality string (unknown → Common grey). */
export const qualityColor = (quality: string | null | undefined): string =>
	QUALITY_RGB[normalizeQuality(quality) ?? "Common"];
