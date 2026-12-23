"use client";

// Undo for the rolls of a tool that has no undo of its own (#1660): each roll
// remembers what it replaced. It gives way to the maker's own changes: once
// something was changed after a roll, that roll can no longer be taken back.

import { useState } from "react";

const MOST = 50;

interface Roll<T> {
	after: T;
	before: T;
}

export interface RollUndo<T> {
	canUndo: boolean;
	/** Call it with what a roll replaced and what it put there. */
	rolled: (before: T, after: T) => void;
	undo: () => void;
}

export function useRollUndo<T>(
	now: T,
	restore: (before: T) => void,
	same: (a: T, b: T) => boolean = Object.is
): RollUndo<T> {
	const [rolls, setRolls] = useState<readonly Roll<T>[]>([]);
	const last = rolls.at(-1);
	const canUndo = last !== undefined && same(last.after, now);
	return {
		canUndo,
		rolled: (before, after) =>
			setRolls((all) => [
				// What was changed by hand since the last roll starts a new line.
				...(canUndo ? all.slice(1 - MOST) : []),
				{ after, before },
			]),
		undo: () => {
			if (last && canUndo) {
				restore(last.before);
				setRolls((all) => all.slice(0, -1));
			}
		},
	};
}
