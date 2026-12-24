// The Weapon Repair Kit (#1658): crafted from custom weapons on the Blueprints
// page and used on the website (./weapon-repair.ts). No shop sells it (price 0),
// and like the tags it waits for no game contract function: the
// ensure-released-items job adds it with the API deploy that can use it.
import { WEAPON_KITS } from "@hype/contracts/weapon-kits";

import { type CatalogItemDef, ensureReleasedItems } from "./released-items";

const { repair } = WEAPON_KITS;

export const WEAPON_KIT_ITEMS: readonly CatalogItemDef[] = [
	{
		description:
			"Use it on a worn custom weapon you own to give it durability back. Most repairs work, some do little and some fail; you see the exact chances first. A failed repair never damages your weapon. The kit is used up. Not for broken weapons or the weapons of Legends.",
		function: repair.function,
		image: "art/items/weapon-repair-kit.svg",
		legacyId: repair.legacyId,
		name: repair.type,
		price: 0,
		quality: "Rare",
		type: repair.type,
	},
];

/** Adds the kits to the catalog when they are missing (how many were added). */
export const ensureWeaponKitItems = (): Promise<number> =>
	ensureReleasedItems([...WEAPON_KIT_ITEMS]);
