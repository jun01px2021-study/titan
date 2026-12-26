/** Where the pictures on top of a map's page are. */
export interface HeroPlace {
	index: number;
	/** The picture before it, which is still fading out. */
	left: number | null;
}

export const HERO_START: HeroPlace = { index: 0, left: null };

/** The place after a move to picture `to`; past an end it goes round. */
export function heroAt(from: HeroPlace, to: number, count: number): HeroPlace {
	const index = ((to % count) + count) % count;
	return index === from.index ? from : { index, left: from.index };
}

/**
 * Does picture `i` load now? Each is up to 220 KB and 14 MB of memory (#1459,
 * #1819), and many visitors never see the second. So: the one shown, the one
 * fading out, the next one shortly before its turn (`soon`), and both
 * neighbours while the visitor is on the pictures (`held`) and may page.
 */
export function heroLoads(
	i: number,
	{ index, left }: HeroPlace,
	{ count, held, soon }: { count: number; held: boolean; soon: boolean }
): boolean {
	if (i === index || i === left) {
		return true;
	}
	const ahead = (i - index + count) % count;
	return (ahead === 1 && (soon || held)) || (ahead === count - 1 && held);
}
