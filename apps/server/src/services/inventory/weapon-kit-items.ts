// The Weapon Repair Kit (#1658) and the Weapon Reinforcement Kit (#1844): crafted
// from custom weapons on the Blueprints page, with the blueprints that takes
// (#1895, the list is @hype/contracts/blueprint-items), and used on the website
// (./weapon-kit-use.ts). No shop sells them (price 0), and like the tags they
// wait for no game contract function: the ensure-released-items job adds them
// with the API deploy that can use them.
import {
	BLUEPRINT_ITEM_TYPE,
	BLUEPRINT_ITEMS,
	BLUEPRINT_SOURCE,
	blueprintMakes,
} from "@hype/contracts/blueprint-items";
import { WEAPON_KITS } from "@hype/contracts/weapon-kits";
import { StoreItemModel } from "@hype/db";

import { invalidateStoreCatalog } from "./catalog-cache";
import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

const { reinforce, repair } = WEAPON_KITS;

export const WEAPON_KIT_ITEMS: readonly CatalogItemDef[] = [
	{
		description:
			"Use it on a worn custom weapon you own to give it durability back. Most repairs work, some do little and some fail; you see the exact chances first. A failed repair never damages your weapon. The kit is used up. Not for broken weapons or the weapons of Legends.",
		function: repair.function,
		image: "art/items/weapon-repair-kit.webp",
		legacyId: repair.legacyId,
		name: repair.type,
		price: 0,
		quality: "Rare",
		type: repair.type,
	},
	{
		description:
			"Use it on a custom weapon you own at full durability to add 50% on top, up to 200%. It never fails, and the extra wears off first. Repair a worn weapon first. The kit is used up. Not for broken weapons or the weapons of Legends.",
		function: reinforce.function,
		image: "art/items/weapon-reinforcement-kit.webp",
		legacyId: reinforce.legacyId,
		name: reinforce.type,
		price: 0,
		quality: "Epic",
		type: reinforce.type,
	},
];

/** One definition per line of the list. */
export const BLUEPRINT_CATALOG_ITEMS: readonly CatalogItemDef[] =
	BLUEPRINT_ITEMS.map((item) => ({
		description: `Makes ${blueprintMakes(item)} out of ${item.weapons} custom weapons on the Blueprints page. One craft uses the blueprint and the weapons up. It drops ${BLUEPRINT_SOURCE}.`,
		function: "blueprint",
		image: `art/items/${item.picture}.webp`,
		legacyId: item.legacyId,
		name: item.name,
		price: 0,
		quality: item.quality,
		type: BLUEPRINT_ITEM_TYPE,
	}));

/** Adds the kits and the blueprints to the catalog when they are missing (how many were added). */
export const ensureWeaponKitItems = (): Promise<number> =>
	ensureReleasedItems([...WEAPON_KIT_ITEMS, ...BLUEPRINT_CATALOG_ITEMS]);

/**
 * The kits already in the catalog get their rendered picture (#1896) instead
 * of the first, drawn one (the same name, as .svg). A picture staff chose
 * stays. Returns how many items changed.
 */
export async function fixWeaponKitPictures(): Promise<number> {
	const results = await Promise.all(
		WEAPON_KIT_ITEMS.map(({ image, legacyId }) =>
			StoreItemModel.updateMany(
				{ image: image.replace(".webp", ".svg"), legacyId },
				{ $set: { image } }
			)
		)
	);
	const changed = results.reduce((sum, r) => sum + r.modifiedCount, 0);
	if (changed > 0) {
		invalidateStoreCatalog();
	}
	return changed;
}
