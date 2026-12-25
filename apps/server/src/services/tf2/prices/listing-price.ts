// The price of an item from the listings backpack.tf has for its name: the
// median of the plain copies, buy and sell orders together. A copy with
// paint, strange parts, spells, a killstreak or a low craft number costs
// more and is left out, and so is a price far from the others: one buy
// order was about 48 times the usual price (#1375). Pure.

import { wearFromDecimal } from "@hype/contracts/tf2-items/skin";
import {
	type ItemSpec,
	QUALITY_IDS,
} from "@hype/contracts/tf2-trading/item-spec";
import { SCRAP_PER_REFINED } from "@hype/contracts/tf2-trading/price";
import { z } from "zod";

import { median } from "../../market/price-math";

/** Fewer plain listings than this say nothing about a price. */
const MIN_LISTINGS = 3;
/** What has to be left once the outliers are gone. */
const MIN_AGREEING = 2;
/** Accounts that have to sell the item before the site sells it too. */
const MIN_SELLERS = 5;
/** Of those accounts, the part that has to agree on the price. */
const MIN_SELLERS_AGREEING = 2 / 3;
/** A price this many times above or below the median is an outlier. */
const OUTLIER_FACTOR = 3;

/** Traders count every key the same, usable in crafting or not. */
const KEY = 5021;

/**
 * The highest craft number collectors pay for. Every crafted copy has a
 * number, and an item such as Buck Turner All-Stars has no copy without one.
 */
const LOW_CRAFT_NUMBER = 100;

/** Attribute definition indexes of the game files. */
const ATTRIBUTE = {
	australium: 2027,
	craftNumber: 229,
	effect: 134,
	elevatedStrange: 214,
	festivized: 2053,
	killstreakTier: 2025,
	paintCan: 142,
	skin: 834,
	tauntEffect: 2041,
	wear: 725,
} as const;

/**
 * What makes a copy worth something else: paint (142, 261), strange parts
 * (379 to 384), spells (1004 to 1009), a killstreak's sheen and effect (2013,
 * 2014) come with the tier below, and a kit or strangifier made for one item
 * (2012). A low craft number is looked at by itself.
 */
const EXTRA_ATTRIBUTES: ReadonlySet<number> = new Set([
	142, 261, 379, 380, 381, 382, 383, 384, 1004, 1005, 1006, 1007, 1008, 1009,
	2012,
]);

/** The same extras in a trader's own words. */
const EXTRA_WORDS =
	/\b(?:paint(?:ed)?|parts?|spell(?:s|ed)?|spectral|footprints|exorcism|halloween fire|pumpkin bombs|voices from below)\b/i;
/** "No paint, no parts" says the opposite; the rest of the sentence with it. */
const NEGATED =
	/\b(?:no|not|non|without|except|excluding|don'?t)\b[^.!;|\n]*/gi;

const numeric = z.coerce.number();
const optionalNumeric = numeric.optional().catch(undefined);

const attributeSchema = z.object({
	defindex: numeric,
	float_value: optionalNumeric,
	value: optionalNumeric,
});
type Attribute = z.infer<typeof attributeSchema>;

/** The fields read from one listing; it carries many more. */
const listingSchema = z.object({
	currencies: z.object({
		keys: numeric.optional(),
		metal: numeric.optional(),
		/** Only on Marketplace.tf's listings, which ask real money. */
		usd: z.unknown().optional(),
	}),
	details: z.string().nullish().catch(null),
	item: z.object({
		attributes: z.array(attributeSchema).nullish(),
		flag_cannot_craft: z.unknown().optional(),
		quality: numeric,
	}),
	/** "sell" or "buy". */
	intent: z.string().optional().catch(undefined),
	/** Who made the listing. */
	steamid: z.string().optional().catch(undefined),
});
type BackpackListing = z.infer<typeof listingSchema>;

/** What the listings of a name are compared with. */
export interface WantedCopy {
	/** The scrap one key is worth. */
	keyScrap: number;
	/** The name that was asked for. */
	name: string;
	spec: ItemSpec;
	/** A tool: a paint can has a paint, and that is the item itself. */
	tool: boolean;
}

/** An attribute's whole number, which some answers put in `float_value`. */
function wholeValue(attribute: Attribute | undefined): number | undefined {
	if (!attribute) {
		return;
	}
	const { float_value: float, value } = attribute;
	return float !== undefined && float >= 1 ? Math.round(float) : value;
}

/** True for "#42", not for "#76826" or a buy order that names no number. */
function hasLowCraftNumber(attribute: Attribute): boolean {
	const number = wholeValue(attribute) ?? 0;
	return (
		attribute.defindex === ATTRIBUTE.craftNumber &&
		number > 0 &&
		number <= LOW_CRAFT_NUMBER
	);
}

/** True when nothing on the copy but what the item itself has. */
function isPlain(
	{ details, item }: BackpackListing,
	{ name, tool }: WantedCopy
): boolean {
	const extra = (item.attributes ?? []).some(
		(attribute) =>
			hasLowCraftNumber(attribute) ||
			(EXTRA_ATTRIBUTES.has(attribute.defindex) &&
				!(tool && attribute.defindex === ATTRIBUTE.paintCan))
	);
	if (extra) {
		return false;
	}
	// The words of a tool's or war paint's listing are about paint and parts.
	return (
		tool ||
		EXTRA_WORDS.test(name) ||
		!EXTRA_WORDS.test((details ?? "").replace(NEGATED, " "))
	);
}

/** True when the copy has the quality, effect and the rest of the spec. */
function isSameItem({ item }: BackpackListing, { spec }: WantedCopy): boolean {
	const found = new Map(
		(item.attributes ?? []).map((attribute) => [attribute.defindex, attribute])
	);
	const effect =
		wholeValue(found.get(ATTRIBUTE.effect)) ??
		wholeValue(found.get(ATTRIBUTE.tauntEffect));
	const skin = wholeValue(found.get(ATTRIBUTE.skin));
	const decimal = found.get(ATTRIBUTE.wear)?.float_value;
	const wear = decimal === undefined ? spec.wear : wearFromDecimal(decimal);
	return (
		spec.quality !== undefined &&
		item.quality === QUALITY_IDS[spec.quality] &&
		(spec.defindex === KEY ||
			Boolean(item.flag_cannot_craft) === (spec.craftable === false)) &&
		effect === spec.effect &&
		(skin === undefined || skin === spec.skin) &&
		wear === spec.wear &&
		(wholeValue(found.get(ATTRIBUTE.killstreakTier)) ?? 0) ===
			(spec.killstreak ?? 0) &&
		found.has(ATTRIBUTE.australium) === Boolean(spec.australium) &&
		found.has(ATTRIBUTE.festivized) === Boolean(spec.festivized) &&
		(spec.quality === "strange" ||
			found.has(ATTRIBUTE.elevatedStrange) === Boolean(spec.elevatedStrange))
	);
}

/** The asked price in half scrap, a whole number; 0 for one in real money. */
function halfScrap(
	{ currencies }: BackpackListing,
	{ keyScrap }: WantedCopy
): number {
	if (currencies.usd !== undefined && currencies.usd !== null) {
		return 0;
	}
	const keys = (currencies.keys ?? 0) * keyScrap * 2;
	const metal = (currencies.metal ?? 0) * SCRAP_PER_REFINED * 2;
	return Math.round(keys) + Math.round(metal);
}

export interface ListingPrice {
	/** How many listings the median was taken from. */
	listings: number;
	scrap: number;
}

interface CountedListing {
	/** In half scrap. */
	price: number;
	/** The account that sells it; null for a buy order. */
	seller: string | null;
}

/** The listings that are this very item. One that cannot be read is left out. */
const countedListings = (
	listings: readonly unknown[],
	wanted: WantedCopy
): CountedListing[] =>
	listings.flatMap((row) => {
		const { data } = listingSchema.safeParse(row);
		if (!(data && isSameItem(data, wanted) && isPlain(data, wanted))) {
			return [];
		}
		const price = halfScrap(data, wanted);
		const seller = data.intent === "sell" ? (data.steamid ?? null) : null;
		return price > 0 ? [{ price, seller }] : [];
	});

/** The median without the outliers; null when too few prices are left. */
function agreedPrice(
	prices: readonly number[],
	least: number,
	leastAgreeing: number
): ListingPrice | null {
	const middle = median([...prices]);
	if (middle === null || prices.length < least) {
		return null;
	}
	const agreeing = prices.filter(
		(price) =>
			price <= middle * OUTLIER_FACTOR && price * OUTLIER_FACTOR >= middle
	);
	const agreed = median(agreeing);
	return agreed === null || agreeing.length < leastAgreeing
		? null
		: { listings: agreeing.length, scrap: agreed / 2 };
}

/**
 * The median of the listings that are this very item, or null when too few
 * are, or too few agree.
 */
export const priceOfListings = (
	listings: readonly unknown[],
	wanted: WantedCopy
): ListingPrice | null =>
	agreedPrice(
		countedListings(listings, wanted).map(({ price }) => price),
		MIN_LISTINGS,
		MIN_AGREEING
	);

/**
 * What the site itself may sell the item for: the median over the accounts
 * that sell it, each counted once at its lowest price, and never less than the
 * price above. Null when too few accounts sell it or agree.
 */
export function salePriceOfListings(
	listings: readonly unknown[],
	wanted: WantedCopy
): ListingPrice | null {
	const lowest = new Map<string, number>();
	for (const { price, seller } of countedListings(listings, wanted)) {
		if (seller !== null) {
			lowest.set(seller, Math.min(price, lowest.get(seller) ?? price));
		}
	}
	const sale = agreedPrice(
		[...lowest.values()],
		MIN_SELLERS,
		Math.max(MIN_SELLERS, Math.ceil(lowest.size * MIN_SELLERS_AGREEING))
	);
	const guide = priceOfListings(listings, wanted);
	return sale && guide
		? { ...sale, scrap: Math.max(sale.scrap, guide.scrap) }
		: null;
}
