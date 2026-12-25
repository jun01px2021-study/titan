// What a change of the loadout looks like before the server has answered
// (#1533), on the two cached lists that show it: the loadout itself and "where
// is my item worn" (the Equip buttons). Pure; use-loadout.ts saves.
import type {
	ItemDef,
	LoadoutResponse,
	LoadoutSlotDef,
	LoadoutSlotView,
	OwnedWearablesResponse,
} from "@hype/contracts/inventory";
import type { SetServerPresetResponse } from "@hype/contracts/loadout-presets";
import { isMiniHatSlot } from "@hype/contracts/mini-hat-type";

/** One slot to change: what is sent, and what is shown meanwhile. */
export interface SlotChange {
	/** An owned copy, a random favourite, or null to empty the slot. */
	body: { inventoryId: string } | { random: true } | null;
	/** The item going in, where all of it is known. */
	item?: ItemDef;
	/** Its item id, enough for the Equip buttons. */
	itemId?: string;
	/** Random: how many favourites fit, when known. */
	poolSize?: number | null;
	/** The serial of the copy going in, where it is known. */
	serial?: number | null;
	slot: LoadoutSlotDef;
}

export interface SlotChanges {
	changes: SlotChange[];
	preset: number;
}

/** A saved slot, with the slot of the same preset its item was taken out of. */
export type SlotAnswer = LoadoutSlotView & { movedFrom?: number | null };

/** The slot with nothing in it. */
export const emptied = (view: LoadoutSlotView): LoadoutSlotView => ({
	...view,
	favourite: false,
	item: null,
	poolSize: null,
	random: false,
	rolled: null,
});

function changed(view: LoadoutSlotView, change: SlotChange): LoadoutSlotView {
	if (change.body === null) {
		return emptied(view);
	}
	if ("random" in change.body) {
		const poolSize = change.poolSize ?? null;
		return { ...emptied(view), poolSize, random: true };
	}
	// Without the item there is nothing true to draw: the reload shows it.
	return change.item ? { ...emptied(view), item: change.item } : view;
}

/** Run `edit` on every slot of one preset. */
export const editPreset = (
	data: LoadoutResponse,
	preset: number,
	edit: (view: LoadoutSlotView) => LoadoutSlotView
): LoadoutResponse => ({
	...data,
	presets: data.presets.map((p) =>
		p.preset === preset ? { ...p, slots: p.slots.map(edit) } : p
	),
});

/**
 * Does the copy in this slot move to another one? One mini hat copy is in one
 * of the hat slots at most (#1998); two of the same hat are two copies.
 */
const movesAway = (view: LoadoutSlotView, changes: SlotChange[]): boolean => {
	const serial = view.item?.serial;
	return (
		isMiniHatSlot(view.slot) &&
		Boolean(serial) &&
		changes.some((c) => isMiniHatSlot(c.slot.slot) && c.serial === serial)
	);
};

/** The loadout with the changes in their slots. */
export const showSlots = (
	data: LoadoutResponse,
	{ changes, preset }: SlotChanges
): LoadoutResponse =>
	editPreset(data, preset, (view) => {
		const change = changes.find((c) => c.slot.slot === view.slot);
		if (change) {
			return changed(view, change);
		}
		return movesAway(view, changes) ? emptied(view) : view;
	});

/**
 * The loadout with the slots as the server answered them. What moved to one of
 * them is out of its old slot.
 */
export const showAnswers = (
	data: LoadoutResponse,
	{ preset }: SlotChanges,
	answers: SlotAnswer[]
): LoadoutResponse =>
	editPreset(data, preset, (view) => {
		const answer = answers.find((a) => a.slot === view.slot);
		if (answer) {
			return answer;
		}
		return answers.some((a) => a.movedFrom === view.slot)
			? emptied(view)
			: view;
	});

/** The loadout with a server's preset (#169) set, or taken off with null. */
export function showServerPreset(
	data: LoadoutResponse,
	{ preset, serverId }: SetServerPresetResponse
): LoadoutResponse {
	const { [serverId]: _before, ...others } = data.serverPresets ?? {};
	return {
		...data,
		serverPresets: preset === null ? others : { ...others, [serverId]: preset },
	};
}

/** Where each item is worn, with the changes in it. */
export function showWorn(
	data: OwnedWearablesResponse,
	{ changes, preset }: SlotChanges
): OwnedWearablesResponse {
	const slots = new Set(changes.map((c) => c.slot.slot));
	return {
		...data,
		items: data.items.map((item) => {
			const kept = item.worn.filter(
				(w) => w.preset !== preset || !slots.has(w.slot)
			);
			const added = changes
				.filter((c) => c.itemId === item.itemId)
				.map(({ slot }) => ({ label: slot.label, preset, slot: slot.slot }));
			return kept.length === item.worn.length && added.length === 0
				? item
				: { ...item, worn: [...kept, ...added] };
		}),
	};
}
