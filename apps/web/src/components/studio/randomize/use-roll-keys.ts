"use client";

// D rolls the dice in every creator tool (#1660), and Ctrl+Z takes a roll back
// in the tools that have no undo of their own. Text boxes, open dialogs and
// menus keep their keys.

import { useEffect, useRef } from "react";

import { isForEditor } from "@/components/mvm/use-edit-keys";
import { keyOf } from "@/lib/mvm/shortcuts";

const TYPE_AHEAD = "[role=combobox]";

export const isRollKey = (
	event: Pick<
		KeyboardEvent,
		"altKey" | "code" | "ctrlKey" | "key" | "metaKey" | "shiftKey"
	>
): boolean =>
	!(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) &&
	keyOf(event) === "d";

const isUndoKey = (event: KeyboardEvent): boolean =>
	(event.ctrlKey || event.metaKey) &&
	!(event.altKey || event.shiftKey) &&
	keyOf(event) === "z";

export function useRollKeys(on: {
	/** Left out where a roll is saved at once. */
	roll?: () => void;
	/** Left out in a tool whose own Ctrl+Z does it. */
	undo?: () => void;
}) {
	const live = useRef(on);
	useEffect(() => {
		live.current = on;
	});
	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			const run =
				(isRollKey(event) && live.current.roll) ||
				(isUndoKey(event) && live.current.undo);
			const picking =
				event.target instanceof HTMLElement && event.target.matches(TYPE_AHEAD);
			if (!run || event.repeat || picking || !isForEditor(event)) {
				return;
			}
			event.preventDefault();
			run();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);
}
