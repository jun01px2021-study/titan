// Which backpack.tf price belongs to an item of the Outpost, and the names
// backpack.tf lists it under. Pure: the catalog is handed in.
//
// Paint and a craft number do not change the price here: it is the price of
// the plain item, as backpack.tf lists it. Whatever does change it (quality,
// effect, skin and wear, killstreak, Australium, Festivized, Strange as a
// second quality, not craftable) is part of the price's key.

import { type ItemSpec, specKey } from "@hype/contracts/tf2-trading/item-spec";
import type {
	CatalogItem,
	CatalogKind,
} from "@hype/contracts/tf2-trading/items";

import { type FaceCatalog, itemFace } from "../catalog/item-face";

const LEADING_THE = /^The /;

/** The Mann Co. Supply Crate Key. */
const KEY = 5021;

export interface PriceCatalog extends FaceCatalog {
	item: (defindex: number) => CatalogItem | undefined;
}

/**
 * A retired event key is a Mann Co. Supply Crate Key now: the game gives it
 * the same name under a definition index of its own, and players count it as
 * any other key.
 */
export function asCurrentKey(catalog: PriceCatalog, item: ItemSpec): ItemSpec {
	const known = catalog.item(item.defindex);
	return known?.kind === "key" && known.name === catalog.item(KEY)?.name
		? { ...item, defindex: KEY }
		: item;
}

/** The quality left open in a want: the plain copy already meets "any". */
function plainQuality(spec: ItemSpec, kind: CatalogKind): ItemSpec["quality"] {
	if (spec.quality) {
		return spec.quality;
	}
	if (spec.skin !== undefined || kind === "warpaint") {
		return "decorated";
	}
	return spec.effect === undefined ? "unique" : "unusual";
}

/**
 * The spec an item is priced as, or null for one that has no single price: an
 * Unusual of any effect, a skin of any wear, a crate of an unknown series.
 */
export function pricedSpec(spec: ItemSpec, kind: CatalogKind): ItemSpec | null {
	const quality = plainQuality(spec, kind);
	const { effect, skin, wear } = spec;
	const painted = kind === "warpaint" || quality === "decorated";
	if (
		kind === "crate" ||
		quality === "normal" ||
		(quality === "unusual" && effect === undefined) ||
		(painted && skin === undefined) ||
		(skin !== undefined && wear === undefined)
	) {
		return null;
	}
	return {
		defindex: spec.defindex,
		quality,
		...(spec.australium ? { australium: true } : {}),
		...(spec.craftable === false ? { craftable: false } : {}),
		...(effect === undefined ? {} : { effect }),
		...(spec.elevatedStrange && quality !== "strange"
			? { elevatedStrange: true }
			: {}),
		...(spec.festivized ? { festivized: true } : {}),
		...(spec.killstreak ? { killstreak: spec.killstreak } : {}),
		...(skin === undefined ? {} : { skin, wear }),
	};
}

export interface PriceTarget {
	key: string;
	spec: ItemSpec;
}

/** The price row of an item; null when it has no single price. */
export function priceTarget(
	catalog: PriceCatalog,
	item: ItemSpec
): PriceTarget | null {
	const current = asCurrentKey(catalog, item);
	const known = catalog.item(current.defindex);
	const spec = known ? pricedSpec(current, known.kind) : null;
	return spec ? { key: specKey(spec), spec } : null;
}

/**
 * The names to ask backpack.tf for, best first: "Strange Rocket Launcher",
 * "Non-Craftable Taunt: Conga". A Unique item is tried by its full name, "The
 * Black Box", then without "The". An Unusual is tried by its effect, then
 * under its general name, of which only the listings with the effect count.
 */
export function listingNames(
	catalog: PriceCatalog,
	spec: ItemSpec
): readonly string[] {
	const item = catalog.item(spec.defindex);
	if (!item) {
		return [];
	}
	const looks: ItemSpec[] = [spec];
	if (spec.effect !== undefined) {
		looks.push({ ...spec, effect: undefined });
	}
	const prefix = spec.craftable === false ? "Non-Craftable " : "";
	const names = looks.flatMap((look) => {
		const { name } = itemFace(catalog, item, look);
		return [name, name.replace(LEADING_THE, "")];
	});
	return [...new Set(names)].map((name) => `${prefix}${name}`);
}
