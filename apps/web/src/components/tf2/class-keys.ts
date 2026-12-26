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

/** Where an arrow key goes from a class, round the ends; undefined for any
 * other key. */
export function stepClass(at: TfClass, key: string): TfClass | undefined {
	const by = STEPS[key];
	if (by === undefined) {
		return;
	}
	const index = CLASSES.findIndex(({ id }) => id === at);
	return CLASSES[(index + by + CLASSES.length) % CLASSES.length]?.id;
}
