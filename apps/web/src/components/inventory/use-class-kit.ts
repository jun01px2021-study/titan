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
	type KitItem,
	type SlotId,
	withItem,
} from "@/components/tf2/loadout-kit";
import { loadoutPayload } from "@/components/tf2/loadouts/loadout-payload";
import {
	usePresetLoadouts,
	useSavePresetLoadout,
} from "@/components/tf2/loadouts/use-preset-loadouts";
import {
	type Dressed,
	type SlotRandom,
	withoutRandom,
} from "@/components/tf2/random-slots";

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
	const { held, kit, random } = wornBy(worn.data, cls.id);
	const save = (catalog: ClassCatalog, next: Dressed, inHand = held) => {
		const payload = loadoutPayload(
			{ cls: cls.id, effect: "", held: inHand, name: "", ...next },
			catalog
		);
		saveKit.mutate({ payload, preset });
	};
	/** A kept weapon makes room: it would go first in game. */
	const freeKept = (slot: SlotId) => {
		const { inUse, place } = keptIn(kept, cls, preset, slot);
		if (inUse && place !== null) {
			saveKept.mutate({
				classType: cls.classType,
				inventoryId: null,
				preset,
				slot: place,
			});
		}
	};
	/** Puts an item in a slot, or empties it. The slot is no longer random. */
	const put = (
		catalog: ClassCatalog,
		slot: SlotId,
		pick: KitItem | undefined
	): Dressed => {
		freeKept(slot);
		if (pick === kit[slot] && !random[slot]) {
			return { kit, random };
		}
		const next = {
			kit: withItem(kit, slot, pick),
			random: withoutRandom(random, slot),
		};
		save(catalog, next, pick && isWeaponSlot(slot) ? slot : held);
		return next;
	};
	/** Makes a slot random, or gives it its normal item again. */
	const setRandom = (
		catalog: ClassCatalog,
		slot: SlotId,
		picks: SlotRandom | undefined
	): Dressed => {
		if (picks) {
			freeKept(slot);
		}
		const rest = withoutRandom(random, slot);
		const next = { kit, random: picks ? { ...rest, [slot]: picks } : rest };
		save(catalog, next);
		return next;
	};
	return { held, kit, put, random, save, setRandom, worn };
}
