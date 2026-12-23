// Turns one item of Steam's GetPlayerItems answer into the trading board's
// item model: the defindex and quality as Steam numbers them, the attributes
// traders price by from the item's attribute list, and the name, icon and
// classes from the item catalog. Items read here are concrete: every boolean
// attribute and the killstreak tier are set, and effect, paint, skin, wear and
// craft number are set when the item has them.

import { skinSchema, wearFromDecimal } from "@hype/contracts/tf2-items/skin";
import {
	type ItemSpec,
	KILLSTREAK_TIERS,
	type KillstreakTier,
	MAX_CRAFT_NUMBER,
	QUALITIES,
	QUALITY_IDS,
} from "@hype/contracts/tf2-trading/item-spec";
import type { CatalogKind, OwnedItem } from "@hype/contracts/tf2-trading/items";
import { paintById } from "@hype/contracts/tf2-trading/paints";

import { itemFace } from "../catalog/item-face";
import type { Tf2ItemCatalog } from "./catalog-port";
import {
	attributeFloat,
	attributeFraction,
	attributeValue,
	hasAttribute,
	type SteamItem,
} from "./player-items";

/** The attributes read, by their defindex in TF2's item schema. */
const ATTRIBUTE = {
	australium: 2027,
	craftNumber: 229,
	effect: 134,
	festivized: 2053,
	killEater: 214,
	killstreakTier: 2025,
	paint: 142,
	/** The skin (paintkit_proto_def_index), a raw whole number. */
	skin: 834,
	tauntEffect: 2041,
	/** The skin's wear (set_item_texture_wear), 0.2 to 1. */
	wear: 725,
} as const;

/**
 * What a copy can have that its spec has no word for and that changes what it
 * is worth: strange parts (379 to 384) and their filters (454 to 456), a decal
 * (152), a new name or description (500, 501), spells (1004 to 1009), the item
 * a kit is for (2012), and a killstreak's effect and sheen (2013, 2014).
 */
const EXTRA_ATTRIBUTES: ReadonlySet<number> = new Set([
	152, 379, 380, 381, 382, 383, 384, 454, 455, 456, 500, 501, 1004, 1005, 1006,
	1007, 1008, 1009, 2012, 2013, 2014,
]);
/** Paint, for either team. On a paint can it is the item itself. */
const PAINT_ATTRIBUTES: ReadonlySet<number> = new Set([142, 261]);

const QUALITY_BY_ID = new Map(
	QUALITIES.map((name) => [QUALITY_IDS[name], name])
);

const EQUIPMENT_KINDS: ReadonlySet<CatalogKind> = new Set([
	"weapon",
	"cosmetic",
	"taunt",
	"warpaint",
]);

const MAX_KILLSTREAK = KILLSTREAK_TIERS.length - 1;

function positive(value: number | undefined): number | undefined {
	return value !== undefined && value > 0 ? value : undefined;
}

function killstreakOf(item: SteamItem): KillstreakTier {
	const tier = positive(attributeFloat(item, ATTRIBUTE.killstreakTier)) ?? 0;
	return Math.min(tier, MAX_KILLSTREAK) as KillstreakTier;
}

/**
 * The attributes that are words in an item's name. They belong to equipment
 * only: a Killstreak Kit carries a killstreak tier, but it is the tier it
 * gives, not one the kit has.
 */
function nameAttributes(
	item: SteamItem,
	quality: ItemSpec["quality"],
	equipment: boolean
): Pick<
	ItemSpec,
	"australium" | "elevatedStrange" | "festivized" | "killstreak"
> {
	if (!equipment) {
		return {
			australium: false,
			elevatedStrange: false,
			festivized: false,
			killstreak: 0,
		};
	}
	return {
		australium: Boolean(positive(attributeFloat(item, ATTRIBUTE.australium))),
		// A strange counter on an item of another quality, as in Strange Unusual.
		elevatedStrange:
			quality !== "strange" && hasAttribute(item, ATTRIBUTE.killEater),
		festivized: Boolean(positive(attributeFloat(item, ATTRIBUTE.festivized))),
		killstreak: killstreakOf(item),
	};
}

/** True when the copy is more than its spec says. */
const hasExtras = (item: SteamItem, equipment: boolean): boolean =>
	Boolean(item.custom_name || item.contained_item) ||
	(item.attributes ?? []).some(
		({ defindex }) =>
			EXTRA_ATTRIBUTES.has(defindex) ||
			(equipment && PAINT_ATTRIBUTES.has(defindex))
	);

/** The optional attributes: unusual effect, paint and craft number. */
function extras(
	item: SteamItem
): Pick<ItemSpec, "craftNumber" | "effect" | "paint"> {
	const effect =
		positive(attributeFloat(item, ATTRIBUTE.effect)) ??
		positive(attributeValue(item, ATTRIBUTE.tauntEffect));
	const tint = positive(attributeFloat(item, ATTRIBUTE.paint));
	// Only a colour a paint can gives counts as painted.
	const paint = tint === undefined ? undefined : paintById(tint)?.id;
	const craftNumber = positive(attributeValue(item, ATTRIBUTE.craftNumber));
	return {
		...(effect ? { effect } : {}),
		...(paint ? { paint } : {}),
		...(craftNumber && craftNumber <= MAX_CRAFT_NUMBER ? { craftNumber } : {}),
	};
}

/**
 * The skin and its wear. An older skin's is known by its definition index, a
 * war paint's by the one skin its tool gives.
 */
function skinOf(
	item: SteamItem,
	kind: CatalogKind,
	known: number | undefined
): Pick<ItemSpec, "skin" | "wear"> {
	if (kind !== "weapon" && kind !== "warpaint") {
		return {};
	}
	const skin =
		known ?? skinSchema.safeParse(attributeValue(item, ATTRIBUTE.skin)).data;
	if (skin === undefined) {
		return {};
	}
	const wear = wearFromDecimal(attributeFraction(item, ATTRIBUTE.wear) ?? 0);
	return { skin, ...(wear ? { wear } : {}) };
}

/**
 * The board's item for one backpack item, or undefined when the board cannot
 * name it: a quality number it does not know, or an item the catalog lacks.
 */
export function mapPlayerItem(
	item: SteamItem,
	catalog: Tf2ItemCatalog
): OwnedItem | undefined {
	const quality = QUALITY_BY_ID.get(item.quality);
	const legacy = catalog.legacySkin(item.defindex);
	const defindex = legacy?.weapon ?? item.defindex;
	const catalogItem = catalog.item(defindex);
	if (!(quality && catalogItem)) {
		return;
	}
	const { kind } = catalogItem;
	const warPaintSkin =
		kind === "warpaint" ? catalog.skins(defindex)?.[0]?.id : undefined;
	const equipment = EQUIPMENT_KINDS.has(kind);
	const spec: ItemSpec = {
		craftable: item.flag_cannot_craft !== true,
		defindex,
		quality,
		...nameAttributes(item, quality, equipment),
		...extras(item),
		...skinOf(item, kind, legacy?.skin ?? warPaintSkin),
	};
	return {
		assetId: String(item.id),
		classes: [...catalogItem.classes],
		...(hasExtras(item, equipment) ? { extras: true } : {}),
		...itemFace(catalog, catalogItem, spec),
		spec,
		tradable: item.flag_cannot_trade !== true,
	};
}
