// One choice of the player's (a tab, a filter), kept in this window's storage
// so it is the same after a restart of the launcher.

export function savedText(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

/** The saved choice when it still is one of `choices`. */
export function savedChoice<T extends string>(
	key: string,
	choices: readonly T[]
): T | null {
	const saved = savedText(key);
	return choices.find((choice) => choice === saved) ?? null;
}

/** Null forgets it. */
export function saveChoice(key: string, value: string | null) {
	try {
		if (value === null) {
			localStorage.removeItem(key);
		} else {
			localStorage.setItem(key, value);
		}
	} catch {
		// Not saved (storage unavailable); still applied.
	}
}
