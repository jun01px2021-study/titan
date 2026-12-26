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
import type { Dressed, RandomSlots } from "@/components/tf2/random-slots";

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
): Dressed & { held: WeaponSlot } {
	const payload = data?.loadouts.find((row) => row.class === cls)?.payload;
	const worn = payload && payloadLoadout(payload, "");
	return {
		held: worn?.held ?? "primary",
		kit: worn?.kit ?? {},
		random: worn?.random ?? {},
	};
}

/** Whether a class wears anything of its own: an item or a random slot. */
const isDressed = ({ kit, random }: Dressed): boolean =>
	Object.keys(kit).length > 0 || Object.keys(random).length > 0;

/** The classes with something picked in this preset: a TF2 item, or a weapon
 * kept in MvM. */
export const filledClasses = (
	kept: WeaponLoadoutData,
	worn: PresetLoadouts | undefined,
	preset: number
): WeaponClassId[] =>
	WEAPON_CLASSES.filter(
		({ classType, id }) =>
			isDressed(wornBy(worn, id)) ||
			LOADOUT_WEAPON_SLOTS.some(
				({ slot }) => pickedIn(kept, { classType, preset, slot }) !== null
			)
	).map(({ id }) => id);

/** A weapon kept in MvM that a class holds. */
export interface KeptInHand {
	inventoryId: string;
	name: string;
	/** Its slot as the kept weapons count them, 0 to 2. */
	place: number;
}

/** One class in one preset. */
export interface ClassWear {
	cls: WeaponClassId;
	held: WeaponSlot;
	/** These go before the TF2 weapon of the same slot. */
	kept: Partial<Record<WeaponSlot, KeptInHand>>;
	kit: Kit;
	preset: number;
	/** The slots that get another item at every spawn. */
	random: RandomSlots;
}

/** All nine classes in a preset, in TF2's order. */
export const classWears = (
	kept: WeaponLoadoutData,
	worn: PresetLoadouts | undefined,
	preset: number
): ClassWear[] =>
	WEAPON_CLASSES.map((cls) => {
		const hands: ClassWear["kept"] = {};
		for (const slot of ["primary", "secondary", "melee"] as const) {
			const { inUse, place } = keptIn(kept, cls, preset, slot);
			if (inUse && place !== null) {
				const { inventoryId, name } = inUse;
				hands[slot] = { inventoryId, name, place };
			}
		}
		return { cls: cls.id, kept: hands, preset, ...wornBy(worn, cls.id) };
	});
