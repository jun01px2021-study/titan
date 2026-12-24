// What the classes wear in a loadout preset, read from the two answers of the
// loadout page: the TF2 items picked for each class, and the weapons kept in
// MvM that go before them in game. No React here.

import type { PresetLoadouts } from "@hype/contracts/tf2-creations/index";
import type { EquippedPosition } from "@hype/contracts/tf2-steam";
import {
	LOADOUT_WEAPON_SLOTS,
	WEAPON_CLASSES,
	type WeaponClass,
	type WeaponClassId,
	type WeaponCopy,
	type WeaponLoadout as WeaponLoadoutData,
} from "@hype/contracts/weapon-loadout";

import type { Kit, SlotId, WeaponSlot } from "@/components/tf2/loadout-kit";
import { payloadLoadout } from "@/components/tf2/loadouts/loadout-payload";

import { positionOf } from "./own-tf2-weapons";
import { pickedIn } from "./use-weapon-loadout";

/** The kept weapons of a class slot by TF2's name of the slot, and the one in
 * use there. */
export function keptIn(
	data: WeaponLoadoutData,
	{ classType, id }: WeaponClass,
	preset: number,
	slot: EquippedPosition | SlotId
): { copies: WeaponCopy[]; inUse: WeaponCopy | null; place: number | null } {
	const place = LOADOUT_WEAPON_SLOTS.find(
		(entry) => positionOf(id, entry.slot) === slot
	)?.slot;
	if (place === undefined) {
		return { copies: [], inUse: null, place: null };
	}
	const copies = data.copies.filter(
		(copy) => copy.classType === classType && copy.slot === place
	);
	const picked = pickedIn(data, { classType, preset, slot: place });
	const inUse = copies.find((copy) => copy.inventoryId === picked) ?? null;
	return { copies, inUse, place };
}

/** What a class wears in the preset. Nothing picked is an empty kit: the
 * player's own Steam items. */
export function wornBy(
	data: PresetLoadouts | undefined,
	cls: WeaponClassId
): { held: WeaponSlot; kit: Kit } {
	const payload = data?.loadouts.find((row) => row.class === cls)?.payload;
	const worn = payload && payloadLoadout(payload, "");
	return { held: worn?.held ?? "primary", kit: worn?.kit ?? {} };
}

/** The classes with something picked in this preset: a TF2 item, or a weapon
 * kept in MvM. */
export const filledClasses = (
	kept: WeaponLoadoutData,
	worn: PresetLoadouts | undefined,
	preset: number
): WeaponClassId[] =>
	WEAPON_CLASSES.filter(
		({ classType, id }) =>
			Object.keys(wornBy(worn, id).kit).length > 0 ||
			LOADOUT_WEAPON_SLOTS.some(
				({ slot }) => pickedIn(kept, { classType, preset, slot }) !== null
			)
	).map(({ id }) => id);
