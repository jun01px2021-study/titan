// The filters of the loadout page (#1771): which slots of a preset show.
// Pure: tested in loadout-filter.test.ts.
import { itemSearchMatcher, itemSearchText } from "@hype/contracts/item-search";
import { itemTypeName } from "@hype/contracts/item-type-names";
import {
	WEAPON_CLASSES,
	type WeaponClass,
	type WeaponClassId,
} from "@hype/contracts/weapon-loadout";
import { defineList, oneOf } from "@hype/ui/lib/list-memory";

import type { LoadoutSlotView } from "./types";

export const SLOT_STATES = ["empty", "filled", "random"] as const;
export type SlotState = (typeof SLOT_STATES)[number];

export const SLOT_STATE_LABELS: Readonly<Record<string, string>> = {
	empty: "Empty",
	filled: "Filled",
	random: "Random item",
} satisfies Record<SlotState, string>;

/** What the page keeps for the next visit (#1623). */
export const LOADOUT_LIST = defineList<{
	class: WeaponClassId | "";
	show: SlotState | "";
}>("loadout", {
	class: oneOf(["", ...WEAPON_CLASSES.map((c) => c.id)], ""),
	show: oneOf(["", ...SLOT_STATES], ""),
});

export interface SlotFilter {
	search: string;
	/** Only slots like this, "" for all. */
	show: SlotState | "";
}

export const isFiltering = ({ search, show }: SlotFilter): boolean =>
	show !== "" || search.trim() !== "";

export function slotState(slot: LoadoutSlotView): SlotState {
	if (slot.random) {
		return "random";
	}
	return slot.item ? "filled" : "empty";
}

/** Whether a slot with these words, in this state, passes the filter. */
const passes = ({ search, show }: SlotFilter) => {
	const found = itemSearchMatcher(search);
	return (text: string, state: SlotState): boolean =>
		(show === "" || show === state) && found(text);
};

/** The slots that pass, found by their name, group, kind and item. */
export function matchingSlots(
	slots: readonly LoadoutSlotView[],
	filter: SlotFilter
): LoadoutSlotView[] {
	const passing = passes(filter);
	return slots.filter((slot) => {
		const item = slot.random ? slot.rolled : slot.item;
		const text = itemSearchText(
			{ name: item?.name, quality: item?.quality },
			slot.label,
			slot.group,
			itemTypeName(slot.category)
		);
		return passing(text, slotState(slot));
	});
}

/** One TF2 slot of a class: a weapon, a cosmetic or the taunt. */
export interface ClassSlot<Id extends string = string> {
	/** Something was picked for it; the player's own Steam item is not that. */
	filled: boolean;
	id: Id;
	/** The item in it, when known. */
	name?: string;
	quality?: string;
	/** What the slot is found by: its name and kind. */
	words: string;
}

/** The first TF2 slot that passes, of one class ("" for any), or null. */
export function matchingClassSlot<Id extends string>(
	slotsOf: (cls: WeaponClass) => readonly ClassSlot<Id>[],
	filter: SlotFilter,
	only: WeaponClassId | ""
): { cls: WeaponClass; slot: Id } | null {
	const passing = passes(filter);
	for (const cls of WEAPON_CLASSES.filter((c) => !only || c.id === only)) {
		for (const { filled, id, name, quality, words } of slotsOf(cls)) {
			const text = itemSearchText({ name, quality }, cls.name, words);
			if (passing(text, filled ? "filled" : "empty")) {
				return { cls, slot: id };
			}
		}
	}
	return null;
}
