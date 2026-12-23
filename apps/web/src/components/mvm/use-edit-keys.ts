"use client";

// The Mission Maker's shortcuts on the window (#1618; lib/mvm/shortcuts says
// which key does what). Text boxes and open dialogs keep their own keys, so a
// box's own undo works as it does everywhere.

import { useEffect, useRef } from "react";

import { type EditAction, keyOf, shortcutOf } from "@/lib/mvm/shortcuts";

const TEXT_BOX =
	"input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select, [contenteditable=true]";
const OVERLAY =
	"[role=dialog], [role=alertdialog], [role=menu], [role=listbox]";

/** Letters pick an option in one of these. */
const TYPE_AHEAD = "[role=combobox]";

export const isTextBox = (target: EventTarget | null): boolean =>
	target instanceof HTMLElement && target.matches(TEXT_BOX);

const overlayOpen = (): boolean =>
	[...document.querySelectorAll(OVERLAY)].some(
		(box) => box.getClientRects().length > 0
	);

/** Whether an event on the window is the editor's to act on. */
export const isForEditor = (event: Event): boolean =>
	!(event.defaultPrevented || isTextBox(event.target) || overlayOpen());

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
			if (!(run && isForEditor(event)) || isPicking(event)) {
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
