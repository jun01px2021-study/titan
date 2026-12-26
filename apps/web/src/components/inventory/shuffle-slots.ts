// What a shuffle of the loadout (#2024) can change, and what the page
// remembers of it. Pure.
import type {
	PresetMoment,
	ShufflePool,
} from "@hype/contracts/loadout-presets";
import { MINI_HAT_SLOT_IDS } from "@hype/contracts/mini-hat-type";
import { PET_SLOT_ID } from "@hype/contracts/pets";
import { TITLE_SLOT_ID } from "@hype/contracts/player-titles";
import { SHUFFLE_POOLS } from "@hype/contracts/preset-ids";
import {
	WEAPON_CLASSES,
	type WeaponClassId,
} from "@hype/contracts/weapon-loadout";
import { WORN_MEDAL_SLOT_ID } from "@hype/contracts/worn-medals";
import { defineList, oneOf } from "@hype/ui/lib/list-memory";

/** Slots that take the one copy you pick, never a random favourite. */
export const PICKED_SLOTS: readonly number[] = [
	PET_SLOT_ID,
	WORN_MEDAL_SLOT_ID,
	...MINI_HAT_SLOT_IDS,
];

/** The server leaves the title alone too. */
export const canShuffle = (slot: number): boolean =>
	slot !== TITLE_SLOT_ID && !PICKED_SLOTS.includes(slot);

/** The slots of these that a shuffle changes now. */
export const openSlots = (
	slots: readonly { slot: number }[],
	locks: readonly number[]
): number[] =>
	slots
		.map(({ slot }) => slot)
		.filter((slot) => canShuffle(slot) && !locks.includes(slot));

/** The groups a shuffle changes: their slots, and how many are locked. */
export function lockGroups(
	slots: readonly { group: string; slot: number }[],
	locks: readonly number[]
): { group: string; ids: number[]; locked: number }[] {
	const groups = new Map<string, number[]>();
	for (const { group, slot } of slots) {
		if (canShuffle(slot)) {
			groups.set(group, [...(groups.get(group) ?? []), slot]);
		}
	}
	return [...groups].map(([group, ids]) => ({
		group,
		ids,
		locked: ids.filter((slot) => locks.includes(slot)).length,
	}));
}

export const POOL_CHOICES: readonly { id: ShufflePool; name: string }[] = [
	{ id: "owned", name: "All my items" },
	{ id: "favourites", name: "Favourites only" },
];

/** When a shuffle or a random preset comes by itself. */
export const MOMENT_CHOICES: readonly {
	id: PresetMoment | "never";
	name: string;
}[] = [
	{ id: "never", name: "Never" },
	{ id: "spawn", name: "Every spawn" },
	{ id: "round", name: "Every round" },
	{ id: "map", name: "Every map" },
];

/** What the page keeps for the next visit: the class its picks are for ("" is
 * every class), and what a shuffle picks from. */
export const PRESET_LIST = defineList<{
	picks: WeaponClassId | "";
	pool: ShufflePool;
}>("loadout-presets", {
	picks: oneOf(["", ...WEAPON_CLASSES.map((c) => c.id)], ""),
	pool: oneOf([...SHUFFLE_POOLS], "owned"),
});
