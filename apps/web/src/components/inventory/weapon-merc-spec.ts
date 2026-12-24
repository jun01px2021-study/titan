// The player of the Weapons card as the 3D stage draws them (#1642): their
// own TF2 cosmetics, and the weapon of the chosen slot in their hands.

import type { EquippedItem } from "@hype/contracts/tf2-steam";
import {
	LOADOUT_WEAPON_SLOTS,
	type WeaponClassId,
} from "@hype/contracts/weapon-loadout";
import {
	type ClassCatalog,
	catalogItem,
	type ItemPick,
	type MercSpec,
	outfitFor,
	ownOutfitOf,
} from "@hype/tf-stage";

import { loadoutOf } from "@/components/tf2/equipped-loadout";

import { positionOf } from "./own-tf2-weapons";

/** The Spy's own Sapper: the item data names no stock weapon for that slot. */
const SAPPER = 735;

export interface MercWeapons {
	cls: WeaponClassId;
	/** What the class has equipped in TF2; empty when it is not known. */
	items: readonly EquippedItem[];
	/** The kept weapon of a weapon slot, by TF2 item definition. */
	kept: Readonly<Partial<Record<number, number>>>;
	/** The weapon slot in their hands. */
	slot: number;
}

/** A weapon the class has in that slot and that has a 3D model. */
function draws(
	catalog: ClassCatalog,
	pick: ItemPick,
	position: string
): boolean {
	const entry = catalogItem(catalog, pick.defindex);
	return entry !== undefined && entry.s === position && !entry.nm;
}

/**
 * Whether a kept weapon can be drawn. `weaponMercSpec` puts the stock weapon
 * in their hands for one that can't.
 */
export const hasWeaponModel = (
	catalog: ClassCatalog,
	cls: WeaponClassId,
	slot: number,
	defindex: number
): boolean => draws(catalog, { defindex }, positionOf(cls, slot));

/** The kept or own weapon of one slot; none stands for the class's stock. */
function weaponPick(
	catalog: ClassCatalog,
	{ cls, items, kept }: MercWeapons,
	slot: number
): ItemPick[] {
	const position = positionOf(cls, slot);
	const keptIndex = kept[slot];
	const own = items.find((item) => item.position === position);
	let pick: ItemPick | undefined;
	if (keptIndex !== undefined) {
		pick = { defindex: keptIndex };
	} else if (own) {
		pick = {
			defindex: own.defindex,
			...(own.style === undefined ? {} : { style: own.style }),
		};
	}
	if (pick && draws(catalog, pick, position)) {
		return [pick];
	}
	return position === "building" ? [{ defindex: SAPPER }] : [];
}

/**
 * The player with the chosen slot's weapon in their hands, in its own stand
 * pose. A weapon without a 3D model gives the class's stock weapon, and a
 * weapon that is worn (boots, a shield) leaves the next one in their hands,
 * as TF2 does: never empty hands.
 */
export function weaponMercSpec(
	catalog: ClassCatalog,
	weapons: MercWeapons
): MercSpec {
	const own = ownOutfitOf(loadoutOf(weapons.items), "red");
	const picks = LOADOUT_WEAPON_SLOTS.flatMap(({ slot }) =>
		weaponPick(catalog, weapons, slot)
	);
	const outfit = outfitFor(
		catalog,
		[...picks, ...(own?.cosmetics ?? [])],
		positionOf(weapons.cls, weapons.slot)
	);
	return {
		cls: weapons.cls,
		items: outfit.items,
		pose: outfit.pose ?? "idle",
		team: "red",
		...(own?.effect === undefined ? {} : { unusual: own.effect }),
	};
}
