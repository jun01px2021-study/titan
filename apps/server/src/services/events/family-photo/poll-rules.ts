// The knock-out rules of the map poll (#385), with no database: how many maps
// each round has, which go on, and when a round ends.
const MAPS_DRAWN = 8;
/** Maps left after each round; a round never has fewer than two. */
const NEXT_SIZES = [4, 2] as const;
const HOUR_MS = 3_600_000;

export interface PlayedRound {
	maps: readonly string[];
	/** Votes per map, in the same order. */
	votes: readonly number[];
}

/** `count` different entries in a random order. */
export function drawMaps(
	pool: readonly string[],
	random: () => number = Math.random
): string[] {
	const left = [...new Set(pool)];
	const drawn: string[] = [];
	while (left.length > 0 && drawn.length < MAPS_DRAWN) {
		drawn.push(...left.splice(Math.floor(random() * left.length), 1));
	}
	return drawn;
}

/** How many maps go on from a round of `size`; 0 after the last one. */
export const nextSize = (size: number): number =>
	NEXT_SIZES.find((next) => next < size) ?? 0;

/** Rounds still to play, this one included, with `size` maps in it. */
export function roundsLeft(size: number): number {
	const next = nextSize(size);
	return next === 0 ? 1 : 1 + roundsLeft(next);
}

/** The end of a round that starts now: an equal part of the time, on the hour. */
export function roundEnd(now: Date, pollEnd: Date, size: number): Date {
	const part = (pollEnd.getTime() - now.getTime()) / roundsLeft(size);
	return new Date(Math.floor((now.getTime() + part) / HOUR_MS) * HOUR_MS);
}

/**
 * The maps of the last round, best first. A tie goes to the map with more
 * votes the round before, and so on; with no votes at all, to the one that
 * was drawn first.
 */
export function ranked(rounds: readonly PlayedRound[]): string[] {
	const drawn = rounds[0]?.maps ?? [];
	const votesOf = (round: PlayedRound, map: string) =>
		round.votes[round.maps.indexOf(map)] ?? 0;
	return [...(rounds.at(-1)?.maps ?? [])].sort((a, b) => {
		for (const round of [...rounds].reverse()) {
			const difference = votesOf(round, b) - votesOf(round, a);
			if (difference !== 0) {
				return difference;
			}
		}
		return drawn.indexOf(a) - drawn.indexOf(b);
	});
}
