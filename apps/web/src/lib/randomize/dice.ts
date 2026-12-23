// The dice every creator tool rolls with (#1660). A seed gives the same
// results every time, so a test can roll a hundred of them and name the one
// that broke.

export interface Dice {
	/** True `share` of the time: 0.25 is one roll in four. */
	chance: (share: number) => boolean;
	/** A whole number from `low` to `high`, both included. */
	int: (low: number, high: number) => number;
	/** From 0 up to, but not, 1. */
	next: () => number;
	/** One of the list. The list must hold something. */
	pick: <T>(list: readonly T[]) => T;
	/** The list in another order; the list itself stays as it is. */
	shuffle: <T>(list: readonly T[]) => T[];
	/** One of the list, those with a greater weight more often. */
	weighted: <T>(list: readonly T[], weight: (item: T) => number) => T;
}

const WHOLE = 4_294_967_296;

/** Mulberry32: small, quick, and even enough for a fun starting point. */
function numbers(seed: number): () => number {
	let state = Math.trunc(seed) % WHOLE;
	return () => {
		state = (state + 0x6d_2b_79_f5) % WHOLE;
		let mixed = state;
		// biome-ignore lint/suspicious/noBitwiseOperators: the generator is made of them
		mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
		// biome-ignore lint/suspicious/noBitwiseOperators: the generator is made of them
		mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
		// biome-ignore lint/suspicious/noBitwiseOperators: the generator is made of them
		return ((mixed ^ (mixed >>> 14)) >>> 0) / WHOLE;
	};
}

export const newSeed = (): number => Math.floor(Math.random() * WHOLE);

export function makeDice(seed: number = newSeed()): Dice {
	const next = numbers(seed);
	const int = (low: number, high: number) =>
		low + Math.floor(next() * (high - low + 1));
	const pick = <T>(list: readonly T[]): T => {
		if (list.length === 0) {
			throw new Error("Nothing to pick from");
		}
		return list[int(0, list.length - 1)] as T;
	};
	return {
		chance: (share) => next() < share,
		int,
		next,
		pick,
		shuffle: (list) => {
			const out = [...list];
			for (let at = out.length - 1; at > 0; at -= 1) {
				const other = int(0, at);
				[out[at], out[other]] = [out[other], out[at]] as [
					(typeof out)[number],
					(typeof out)[number],
				];
			}
			return out;
		},
		weighted: (list, weight) => {
			const total = list.reduce((sum, item) => sum + weight(item), 0);
			let left = next() * total;
			for (const item of list) {
				left -= weight(item);
				if (left < 0) {
					return item;
				}
			}
			return pick(list);
		},
	};
}
