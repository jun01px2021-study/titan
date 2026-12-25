"use client";

// The weapons a player kept in MvM, in the builder's weapon slots (#1726): in
// game a kept weapon and the loadout's weapon share one slot, and the kept one
// goes first. Picking one here is the same choice as on the Weapons card.

import {
	LOADOUT_WEAPON_SLOTS,
	WEAPON_CLASSES,
} from "@hype/contracts/weapon-loadout";
import type { TfClass } from "@hype/tf-stage";

import { positionOf } from "@/components/inventory/own-tf2-weapons";
import { useLoadout } from "@/components/inventory/use-loadout";
import {
	pickedIn,
	useSetWeapon,
	useWeaponLoadout,
} from "@/components/inventory/use-weapon-loadout";
import { WeaponShelf } from "@/components/inventory/weapon-picker";

import type { WeaponSlot } from "./loadout-kit";

const ignore = () => undefined;

export function KeptWeapons({
	cls,
	preset,
	slot,
}: {
	cls: TfClass;
	/** The loadout preset to change; the one in use when left out. */
	preset?: number;
	slot: WeaponSlot;
}) {
	const { data: weapons } = useWeaponLoadout();
	const { data: loadout } = useLoadout();
	const save = useSetWeapon();
	const classType = WEAPON_CLASSES.find(({ id }) => id === cls)?.classType;
	// The Spy's revolver is TF2's "secondary" and the first weapon slot here.
	const place = LOADOUT_WEAPON_SLOTS.find(
		(entry) => positionOf(cls, entry.slot) === slot
	);
	if (!(weapons && loadout && classType && place)) {
		return null;
	}
	const at = {
		classType,
		preset: preset ?? loadout.activePreset,
		slot: place.slot,
	};
	const copies = weapons.copies.filter(
		(copy) => copy.classType === classType && copy.slot === place.slot
	);
	if (copies.length === 0) {
		return null;
	}
	const picked = pickedIn(weapons, at);
	const current = copies.find((copy) => copy.inventoryId === picked) ?? null;
	return (
		<section className="min-w-0 space-y-2">
			<p className="text-pretty text-muted-foreground text-sm">
				{current
					? `In game you hold ${current.name} from your Titan inventory, not the weapon of this loadout.`
					: "Pick a weapon from your Titan inventory and you hold it in game, not the one of this loadout."}
			</p>
			<WeaponShelf
				copies={copies}
				current={current}
				onLook={ignore}
				onPick={(inventoryId) => save.mutate({ ...at, inventoryId })}
				slot={place.slot}
			/>
		</section>
	);
}
