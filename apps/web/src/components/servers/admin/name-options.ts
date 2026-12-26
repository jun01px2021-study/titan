/** Rows drawn at once: the map library has hundreds of names. */
export const NAMES_SHOWN = 50;

const SPACES = /\s+/;

export interface NameOptions {
	/** The typed text, when no name of the list is exactly that. */
	free: string | null;
	/** How many more names match than are shown. */
	more: number;
	names: string[];
}

/**
 * The names that hold every typed word, and the typed text itself when it is
 * none of them. The name that is exactly the typed one comes first, so Enter
 * takes it.
 */
export function nameOptions(
	names: readonly string[],
	typed: string
): NameOptions {
	const text = typed.trim();
	const words = text.toLowerCase().split(SPACES);
	const found = [...new Set(names)].filter((name) => {
		const lower = name.toLowerCase();
		return words.every((word) => lower.includes(word));
	});
	const exact = found.includes(text);
	const ordered = exact
		? [text, ...found.filter((name) => name !== text)]
		: found;
	return {
		free: text && !exact ? text : null,
		more: Math.max(0, ordered.length - NAMES_SHOWN),
		names: ordered.slice(0, NAMES_SHOWN),
	};
}
