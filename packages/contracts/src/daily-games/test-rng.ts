// Tests only: a small seeded generator (Lehmer), so one seed always deals the
// same board and the same rewards. It is repeatable, not secret: never deal a
// real play from it.
import type { Rng, Streams } from "./rng";

const MODULUS = 2_147_483_647;
const MULTIPLIER = 48_271;

export function seededRng(seed: number): Rng {
	// 1..MODULUS-1: the generator stays at 0 forever when it starts there.
	let state = (Math.abs(Math.trunc(seed)) % (MODULUS - 1)) + 1;
	const next = () => {
		state = (state * MULTIPLIER) % MODULUS;
		return state / MODULUS;
	};
	// Seeds that are close together start out close together: skip that part.
	next();
	next();
	next();
	return next;
}

/**
 * A separate generator for one part of a play (0 = the board, 1 = the
 * rewards), so how a player moves never shifts what the reward roll gives.
 */
export const streamRng = (seed: number, stream: number): Rng =>
	seededRng(seed * 31 + stream * 7919 + 17);

/** The streams of a play dealt from `seed`. */
export const streamsOf =
	(seed: number): Streams =>
	(stream) =>
		streamRng(seed, stream);
