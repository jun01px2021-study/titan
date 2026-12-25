// Where the numbers of a play come from: a fresh secret seed of 32 random
// bytes for each play and each weekly bonus, turned into draws with the same
// HMAC as the casino games (@hype/db/lib/fair). The seed stays in the play's
// document and is in no answer.
import type { Streams } from "@hype/contracts/daily-games/rng";
import { generateServerSeed, roll } from "@hype/db/lib/fair";

/** The stream of the weekly bonus (0 is a board, 1 the rewards of a play). */
export const WEEKLY_STREAM = 2;

export const newSeed = generateServerSeed;

/** The generators dealt from `seed`; each stream starts over when asked again. */
export const streamsFrom =
	(seed: string): Streams =>
	(stream) => {
		let nonce = 0;
		return () => {
			const draw = roll(seed, `daily-games:${stream}`, nonce);
			nonce += 1;
			return draw;
		};
	};
