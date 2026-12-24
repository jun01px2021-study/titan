// The keys of the class row (class-picker): 1 to 9 as in TF2's class menu, and
// the arrow keys from one class to the next.

import type { TfClass } from "@hype/tf-stage";

import { CLASSES } from "./classes";

/** The key of each class, in the order of the row. */
export const CLASS_KEYS = CLASSES.map((_, index) => `${index + 1}`);

/** The class a key press picks. */
export function classOfKey(
	event: Pick<
		KeyboardEvent,
		"altKey" | "ctrlKey" | "key" | "metaKey" | "shiftKey"
	>
): TfClass | undefined {
	if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
		return;
	}
	return CLASSES[CLASS_KEYS.indexOf(event.key)]?.id;
}

const STEPS: Readonly<Record<string, number>> = {
	ArrowDown: 1,
	ArrowLeft: -1,
	ArrowRight: 1,
	ArrowUp: -1,
};

/** Where an arrow key goes from a class, round the ends: null is "All", when
 * the row has it, and undefined any other key. */
export function stepClass(
	at: TfClass | null,
	key: string,
	withAll = false
): TfClass | null | undefined {
	const by = STEPS[key];
	if (by === undefined) {
		return;
	}
	const row = [...(withAll ? [null] : []), ...CLASSES.map(({ id }) => id)];
	return row[(row.indexOf(at) + by + row.length) % row.length];
}
