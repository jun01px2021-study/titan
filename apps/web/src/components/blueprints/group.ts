// Grouping for the Blueprints pages (no JSX): copies of one item as one
// stack, and the slots of a blueprint as rows. The list card, the sheet, the
// item picker and the confirm dialog all draw from these.
import { type Slot, slotsOf } from "@hype/contracts/blueprint-rules";
import type {
	Blueprint,
	BlueprintInput,
	OwnedItem,
} from "@hype/contracts/blueprints";

import { inputPhrase } from "./labels";

export interface CopyStack {
	/** Copies that are in a slot already. */
	inUse: number;
	items: OwnedItem[];
	/** `${itemId}:${tradable}`, or the row id of a copy shown by itself. */
	key: string;
}

/**
 * Copies of one item as one stack, in first-seen order. Untradable copies
 * are a stack of their own: one of them makes the result untradable. So is
 * every copy with stats of its own (`single`).
 */
export function stackCopies(
	items: readonly OwnedItem[],
	inUse: ReadonlySet<string> = new Set()
): CopyStack[] {
	const stacks = new Map<string, CopyStack>();
	for (const item of items) {
		const key = item.single ? item.id : `${item.itemId}:${item.tradable}`;
		const stack = stacks.get(key) ?? { inUse: 0, items: [], key };
		stack.items.push(item);
		stack.inUse += Number(inUse.has(item.id));
		stacks.set(key, stack);
	}
	return [...stacks.values()];
}

export interface SheetRow {
	/** How many slots the row has. */
	count: number;
	/** The first input of the row (a group shares one kind of input). */
	input: BlueprintInput;
	key: string;
	/** What the row takes: the group text, or "5 Rare items". */
	label: string;
	slots: Slot[];
}

/**
 * The slots of a blueprint in rows: one per input, or one per input group,
 * so nine single cards read as one row "one of each card".
 */
export function sheetRows(blueprint: Blueprint): SheetRow[] {
	const rows = new Map<string, SheetRow>();
	for (const slot of slotsOf(blueprint)) {
		const key = slot.input.group ?? slot.input.id;
		const row = rows.get(key) ?? {
			count: 0,
			input: slot.input,
			key,
			label: slot.input.group ?? inputPhrase(slot.input),
			slots: [],
		};
		row.slots.push(slot);
		row.count += 1;
		rows.set(key, row);
	}
	return [...rows.values()];
}

/** The recipe in words: "5 Rare items + Refined Dust". */
export const recipeText = (blueprint: Blueprint): string =>
	sheetRows(blueprint)
		.map((row) =>
			row.input.group ? `${row.count} cards, one of each` : row.label
		)
		.join(" + ");
