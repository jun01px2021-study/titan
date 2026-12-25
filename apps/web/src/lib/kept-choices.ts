// What a player picked for something they could not pay yet, written down
// while they get credits or gems (#2057). Stored by hooks/use-kept-choices.ts.
// Pure rules, tested in kept-choices.test.ts.

export interface Keep {
	/** Anything JSON can hold: an amount, a recipient, a whole form. */
	choices: object;
	/** The thing on sale, such as `gift:<item id>`: only it gets them back. */
	place: string;
}

/** A trade over Steam takes a while; after this the visit is a new one. */
export const KEPT_MS = 60 * 60 * 1000;

export const keptText = ({ choices, place }: Keep, now: number): string =>
	JSON.stringify({ at: now, choices, place });

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

/** The choices in `text` when they are for `place` and not too old, or null. */
export function keptIn(
	text: string | null,
	place: string,
	now: number
): object | null {
	if (!text) {
		return null;
	}
	let kept: unknown;
	try {
		kept = JSON.parse(text);
	} catch {
		return null;
	}
	if (!isObject(kept) || kept.place !== place || typeof kept.at !== "number") {
		return null;
	}
	const fresh = now - kept.at < KEPT_MS;
	return fresh && isObject(kept.choices) ? kept.choices : null;
}
