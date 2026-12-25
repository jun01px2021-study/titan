"use client";

// The TF2 items of one class in a loadout preset, and how a pick is saved
// (#1726): at once, and a kept weapon in that slot makes room for it.

import type {
	WeaponClass,
	WeaponLoadout,
} from "@hype/contracts/weapon-loadout";
import type { ClassCatalog } from "@hype/tf-stage";

import {
	isWeaponSlot,
	type Kit,
	type KitItem,
	type SlotId,
	withItem,
} from "@/components/tf2/loadout-kit";
import { loadoutPayload } from "@/components/tf2/loadouts/loadout-payload";
import {
	usePresetLoadouts,
	useSavePresetLoadout,
} from "@/components/tf2/loadouts/use-preset-loadouts";

import { keptIn, wornBy } from "./class-wear";
import { useSetWeapon } from "./use-weapon-loadout";

/** The class's items in this preset, and how a pick is saved. */
export function useClassKit(
	cls: WeaponClass,
	preset: number,
	kept: WeaponLoadout
) {
	const worn = usePresetLoadouts(preset);
	const saveKit = useSavePresetLoadout(preset);
	const saveKept = useSetWeapon();
	const { held, kit } = wornBy(worn.data, cls.id);
	const save = (catalog: ClassCatalog, next: Kit, inHand = held) => {
		const payload = loadoutPayload(
			{ cls: cls.id, effect: "", held: inHand, kit: next, name: "" },
			catalog
		);
		saveKit.mutate({ payload, preset });
	};
	/** Puts an item in a slot, or empties it. A kept weapon there makes room:
	 * it would go first in game. */
	const put = (
		catalog: ClassCatalog,
		slot: SlotId,
		pick: KitItem | undefined
	): Kit => {
		const { inUse, place } = keptIn(kept, cls, preset, slot);
		if (inUse && place !== null) {
			saveKept.mutate({
				classType: cls.classType,
				inventoryId: null,
				preset,
				slot: place,
			});
		}
		if (pick === kit[slot]) {
			return kit;
		}
		const next = withItem(kit, slot, pick);
		save(catalog, next, pick && isWeaponSlot(slot) ? slot : held);
		return next;
	};
	return { held, kit, put, save, worn };
}
