"use client";

import { useEffect, useEffectEvent } from "react";

import { type Keep, keptIn, keptText } from "@/lib/kept-choices";

const KEY = "titan:kept-choices";

/** Remembers what was picked, just before the player leaves for a moment. */
export function keepChoices(keep: Keep) {
	try {
		sessionStorage.setItem(KEY, keptText(keep, Date.now()));
	} catch {
		// Storage full or blocked: the way back works, only without the choices.
	}
}

/** The choices kept for `place`, once: a later visit starts fresh. */
function takeChoices(place: string): object | null {
	try {
		const kept = keptIn(sessionStorage.getItem(KEY), place, Date.now());
		if (kept) {
			sessionStorage.removeItem(KEY);
		}
		return kept;
	} catch {
		return null;
	}
}

/**
 * Gives back the choices a player made before they left to get credits or
 * gems (#2057). `restore` runs once, when `ready` and only if something was
 * kept for `place`; it can also open the window the player was in.
 */
export function useKeptChoices<T extends object>(
	place: string | null,
	ready: boolean,
	restore: (choices: Partial<T>) => void
) {
	const onRestore = useEffectEvent(restore);
	useEffect(() => {
		const kept = place && ready ? takeChoices(place) : null;
		if (kept) {
			onRestore(kept as Partial<T>);
		}
	}, [place, ready]);
}
