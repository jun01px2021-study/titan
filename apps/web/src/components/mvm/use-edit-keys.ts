"use client";

// The Mission Maker's shortcuts on the window (#1618; lib/mvm/shortcuts says
// which key does what). Text boxes and open dialogs keep their own keys, so a
// box's own undo works as it does everywhere. Only undo and redo reach the
// mission from the settings of a squad (#1951).

import { useEffect, useRef } from "react";

import { type EditAction, keyOf, shortcutOf } from "@/lib/mvm/shortcuts";

const TEXT_BOX =
	"input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select, [contenteditable=true]";
const OVERLAY =
	"[role=dialog], [role=alertdialog], [role=menu], [role=listbox]";

/** The dialog with settings of the mission: nothing in it is saved apart. */
const SETTINGS = "[data-settings-dialog]";
const IN_SETTINGS: ReadonlySet<EditAction> = new Set<EditAction>([
	"redo",
	"undo",
]);

/** Letters pick an option in one of these. */
const TYPE_AHEAD = "[role=combobox]";

export const isTextBox = (target: EventTarget | null): boolean =>
	target instanceof HTMLElement && target.matches(TEXT_BOX);

const overlayOpen = (isPassed: (box: Element) => boolean): boolean =>
	[...document.querySelectorAll(OVERLAY)].some(
		(box) => box.getClientRects().length > 0 && !isPassed(box)
	);

/** Whether an event on the window is the editor's to act on. */
export const isForEditor = (event: Event, action?: EditAction): boolean =>
	!(
		event.defaultPrevented ||
		isTextBox(event.target) ||
		overlayOpen((box) =>
			Boolean(action && IN_SETTINGS.has(action) && box.matches(SETTINGS))
		)
	);

const isPicking = ({ ctrlKey, metaKey, target }: KeyboardEvent): boolean =>
	!(ctrlKey || metaKey) &&
	target instanceof HTMLElement &&
	target.matches(TYPE_AHEAD);

/**
 * Runs `on[action]` for a shortcut, with the key pressed. The browser keeps
 * the key when there is no handler, or when it answers false: it had nothing
 * to do.
 */
export function useEditKeys(
	on: Readonly<Partial<Record<EditAction, (key: string) => unknown>>>
) {
	const live = useRef(on);
	useEffect(() => {
		live.current = on;
	});
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			const shortcut = shortcutOf(event);
			const run = shortcut ? live.current[shortcut.action] : undefined;
			if (!(run && isForEditor(event, shortcut?.action)) || isPicking(event)) {
				return;
			}
			// Held down, only a step goes on; the browser gets none of it either.
			const rests = event.repeat && !shortcut?.repeats;
			if (rests || run(keyOf(event)) !== false) {
				event.preventDefault();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);
}
