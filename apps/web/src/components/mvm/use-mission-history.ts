"use client";

// Undo and redo of the open mission (#1618). The mission itself stays with
// the drafts, which save every change; this keeps the steps between them. A
// mission that comes from elsewhere (a saved one opened over its draft)
// starts a new history.

import { type KeyboardEvent, useRef, useState } from "react";

import { isSubmitEnter } from "@/lib/keys";
import {
	type History,
	record,
	redo,
	startHistory,
	undo,
} from "@/lib/mvm/history";
import type { Mission } from "@/lib/mvm/mission";

import { isTextBox } from "./use-edit-keys";

/** Writes what a text box still holds, and lets it show the undone value. */
function leaveTextBox() {
	const box = document.activeElement;
	if (box instanceof HTMLElement && isTextBox(box)) {
		box.blur();
	}
}

export function useMissionHistory(
	mission: Mission,
	onChange: (mission: Mission) => void
) {
	const [kept, setKept] = useState(() => startHistory(mission));
	const history = kept.present === mission ? kept : startHistory(mission);
	const latest = useRef(history);
	latest.current = history;
	// Typing is one step until focus, a press or Enter ends the stretch.
	const stretch = useRef(0);
	const endStretch = () => {
		stretch.current += 1;
	};

	const go = (next: History<Mission>) => {
		latest.current = next;
		setKept(next);
		onChange(next.present);
	};
	/** Takes a step; answers the mission it leads to, or null for none. */
	const step = (take: (from: History<Mission>) => History<Mission>) => {
		leaveTextBox();
		const next = take(latest.current);
		if (next === latest.current) {
			return null;
		}
		go(next);
		return next.present;
	};

	return {
		canRedo: history.future.length > 0,
		canUndo: history.past.length > 0,
		change: (next: Mission) => {
			const typing = isTextBox(document.activeElement);
			const after = record(
				latest.current,
				next,
				typing ? stretch.current : null
			);
			if (after !== latest.current) {
				go(after);
			}
		},
		redo: () => step(redo),
		/** For the element around the fields, to tell stretches of typing apart. */
		typing: {
			onBlur: endStretch,
			onKeyDownCapture: (event: KeyboardEvent) => {
				if (
					isSubmitEnter(event) &&
					!(event.target instanceof HTMLTextAreaElement)
				) {
					endStretch();
				}
			},
			onPointerDownCapture: endStretch,
		},
		undo: () => step(undo),
	};
}
