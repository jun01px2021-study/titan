// The random numbers Daily Games is dealt from. The rules only ask for the
// next number; where it comes from is up to the caller. The server draws a
// secret seed for each play from a cryptographic source and makes both streams
// from it (services/daily-games/deal.ts). The tests use a small repeatable
// generator (test-rng.ts).

/** Returns numbers in [0, 1). */
export type Rng = () => number;

/**
 * The generators of one play: 0 is the board, 1 the rewards. Asking for a
 * stream again starts the same numbers again, so a play can be replayed. They
 * are separate so that how a player moves never shifts what the rewards give.
 */
export type Streams = (stream: number) => Rng;

/** Whole number from `min` to `max`, both included. */
export const randInt = (rng: Rng, min: number, max: number): number =>
	min + Math.floor(rng() * (max - min + 1));

/** True once in `n` draws on average. */
export const oneIn = (rng: Rng, n: number): boolean => rng() < 1 / n;

/** A shuffled copy (Fisher-Yates). */
export function shuffled<T>(rng: Rng, items: readonly T[]): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i -= 1) {
		const j = randInt(rng, 0, i);
		const a = out[i] as T;
		out[i] = out[j] as T;
		out[j] = a;
	}
	return out;
}
