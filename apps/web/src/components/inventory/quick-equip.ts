"use client";

// One press of Equip (#2030): the item goes in the loadout in use, in the slot
// the equip step would pick first (equip-words.ts). The step still opens when
// the player has to choose: every fitting slot is full, or it is worn already.
import { plainText } from "@hype/contracts/colour-codes";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { equipLabel, holdsItem, inGameUse, suggestSlots } from "./equip-words";
import { toastError } from "./hooks";
import type { SlotChange, SlotChanges } from "./loadout-changes";
import type { InventoryRow, LoadoutResponse, LoadoutSlotView } from "./types";
import { LOADOUT_KEY, useSaveSlots } from "./use-loadout";

/** The owned copy that is put on. */
export type EquipCopy = Pick<InventoryRow, "id" | "itemId"> &
	Partial<Pick<InventoryRow, "serial">>;

interface QuickChange {
	/** The slot as it was. */
	before: LoadoutSlotView;
	/** The slots the item fits, for the words after it. */
	fits: LoadoutSlotView[];
	save: SlotChanges;
}

/** What one press changes; null when the player has to choose. */
export function quickChange(
	{ id, itemId, serial }: EquipCopy,
	fitting: number[],
	{ activePreset: preset, presets }: LoadoutResponse
): QuickChange | null {
	const views = presets.find((p) => p.preset === preset)?.slots ?? [];
	const fits = views.filter(({ slot }) => fitting.includes(slot));
	const [picked] = suggestSlots(fits, fits, itemId, serial);
	const before = fits.find(({ slot }) => slot === picked);
	if (!before || holdsItem(before, itemId, serial)) {
		return null;
	}
	const change = { body: { inventoryId: id }, itemId, serial, slot: before };
	return { before, fits, save: { changes: [change], preset } };
}

/**
 * What puts the slot back as it was. Null when an item was in it whose copy is
 * not known (only a title's is): another copy can have other marks.
 */
export function undoOf({ before, save }: QuickChange): SlotChanges | null {
	const { copyId, item, poolSize, random } = before;
	let change: SlotChange | null = null;
	if (random) {
		change = { body: { random: true }, poolSize, slot: before };
	} else if (!item) {
		change = { body: null, slot: before };
	} else if (copyId) {
		const { itemId, serial } = item;
		const body = { inventoryId: copyId };
		change = { body, item, itemId, serial, slot: before };
	}
	return change && { changes: [change], preset: save.preset };
}

const CURRENT_LOADOUT = {
	queryFn: () => api.get<LoadoutResponse>("/api/inventory/loadout"),
	queryKey: LOADOUT_KEY,
	staleTime: 30_000,
};

/** Presses take turns: the second emote goes in the slot after the first. */
let turn: Promise<unknown> = Promise.resolve();

/** Equip without a question. It goes on when its button is gone meanwhile. */
export function useQuickEquip() {
	const client = useQueryClient();
	const [busy, setBusy] = useState(false);
	const undo = useSaveSlots(() =>
		toast.success("Your loadout is as it was before")
	);
	const save = useSaveSlots();

	const press = async (
		copy: EquipCopy,
		fitting: number[],
		/** Lets the player choose the loadout and the slot. */
		onAsk: () => void,
		onSent?: () => void
	) => {
		const loadout = await client.fetchQuery(CURRENT_LOADOUT);
		const change = quickChange(copy, fitting, loadout);
		if (!change) {
			onAsk();
			return;
		}
		setBusy(false);
		onSent?.();
		try {
			await save.mutateAsync(change.save);
		} catch {
			// useSaveSlots has put it back and said why.
			return;
		}
		const { before, fits } = change;
		const { preset } = change.save;
		const back = undoOf(change);
		const old = before.item ? plainText(before.item.name) : null;
		const told = [
			old && `It took the place of ${old}.`,
			inGameUse(fits, before.slot)?.text,
		].filter(Boolean);
		toast.success(equipLabel({ already: true, picked: [before], preset }), {
			action: back
				? { label: "Undo", onClick: () => undo.mutate(back) }
				: undefined,
			description: told.join(" ") || undefined,
		});
	};

	const equip = (...args: Parameters<typeof press>) => {
		setBusy(true);
		turn = turn
			.then(() => press(...args))
			.catch(toastError)
			.finally(() => setBusy(false));
	};
	/** The press needs the loadout: asked for as the pointer or focus arrives. */
	const ready = () => client.prefetchQuery(CURRENT_LOADOUT);
	return { busy, equip, ready };
}
