// The dice of "Surprise me" in the theme designer (#1887).

/** A number from 0 up to 1, like Math.random. */
export type Random = () => number;
export type Range = readonly [min: number, max: number];

/** One of `items`, or undefined when there are none. */
export function pick<T>(items: readonly T[], random: Random): T | undefined {
	return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

/** One of `items` that was not there before, while there is another one. */
export function pickNew<T>(
	items: readonly T[],
	wasThere: (item: T) => boolean,
	random: Random
): T | undefined {
	const fresh = items.filter((item) => !wasThere(item));
	return pick(fresh.length > 0 ? fresh : items, random);
}

/** One of `items` as often as `chance` says, from 0 to 1; else undefined. */
export const maybe = <T>(
	items: readonly T[],
	chance: number,
	random: Random
): T | undefined => (random() < chance ? pick(items, random) : undefined);

/** `count` different ones of `items`, or all of them when there are fewer. */
export function some<T>(
	items: readonly T[],
	count: number,
	random: Random
): T[] {
	const left = [...items];
	const out: T[] = [];
	while (out.length < count && left.length > 0) {
		out.push(...left.splice(Math.floor(random() * left.length), 1));
	}
	return out;
}

/** A whole number in `range`, both ends included. */
export const within = ([min, max]: Range, random: Random): number =>
	min + Math.min(max - min, Math.floor(random() * (max - min + 1)));
