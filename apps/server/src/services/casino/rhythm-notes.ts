// The notes of a round of Hold the Beat (#210). Made on the server for every
// round, so no two rounds are the same and none can be learned by heart.
import {
	RHYTHM_LANES,
	RHYTHM_LEAD_MS,
	RHYTHM_SONG_MS,
	type RhythmNote,
} from "@hype/contracts/rhythm-rules";
import { randomInt } from "@hype/db/lib/fair";

/**
 * Beats per minute. Half a beat is never a whole number of 60 Hz frames, and
 * at the fastest it is still longer than RHYTHM_LANE_GAP_MS.
 */
export const RHYTHM_TEMPOS = [112, 118, 126, 134] as const;
/** Half beats in a bar. */
const BAR = 8;

/** Half beats of a bar with a note: the first part is calm, the last full. */
const PARTS: readonly (readonly (readonly number[])[])[] = [
	[
		[0, 2, 4, 6],
		[0, 2, 4, 5, 6],
		[0, 3, 4, 6],
	],
	[
		[0, 1, 2, 4, 6],
		[0, 2, 3, 4, 6],
		[0, 2, 4, 6, 7],
		[0, 3, 4, 6, 7],
	],
	[
		[0, 1, 2, 4, 5, 6],
		[0, 2, 3, 4, 6, 7],
		[0, 2, 4, 5, 6, 7],
		[0, 1, 2, 3, 4, 6],
	],
];
/** One in so many bars starts with two notes at once, after the first part. */
const PAIR_EVERY = 3;

export interface RhythmNotes {
	bpm: number;
	/** By time, the left lane first. */
	notes: RhythmNote[];
}

/** A whole number from `min` to `max`, both included. */
type Pick = (min: number, max: number) => number;

/** randomInt itself never gives its upper limit. */
const pickRandom: Pick = (min, max) => randomInt(min, max + 1);

/** Another lane than the last one, or the same a second time but no third. */
function nextLane(lanes: readonly number[], pick: Pick): number {
	const lane = pick(0, RHYTHM_LANES - 1);
	const [before, last] = lanes.slice(-2);
	return lane === last && lane === before
		? (lane + pick(1, RHYTHM_LANES - 1)) % RHYTHM_LANES
		: lane;
}

/** New notes; the tests give their own `pick` to get the same ones again. */
export function makeRhythmNotes(pick: Pick = pickRandom): RhythmNotes {
	const bpm = RHYTHM_TEMPOS[pick(0, RHYTHM_TEMPOS.length - 1)] ?? 118;
	const half = 30_000 / bpm;
	const bars = Math.floor(RHYTHM_SONG_MS / (BAR * half));
	const lanes: number[] = [];
	const notes: RhythmNote[] = [];
	for (let bar = 0; bar < bars; bar += 1) {
		const part = Math.floor((bar * PARTS.length) / bars);
		const patterns = PARTS[part] ?? [];
		const places = patterns[pick(0, patterns.length - 1)] ?? [];
		for (const place of places) {
			const at = RHYTHM_LEAD_MS + Math.round((bar * BAR + place) * half);
			const lane = nextLane(lanes, pick);
			lanes.push(lane);
			const both =
				place === 0 && part > 0 && pick(1, PAIR_EVERY) === PAIR_EVERY;
			// The left lane of a pair is always the first one in the list.
			const pair = both ? [lane, (lane + 2) % RHYTHM_LANES] : [lane];
			notes.push(...pair.sort((a, b) => a - b).map((l) => ({ at, lane: l })));
		}
	}
	return { bpm, notes };
}

/* Stored as one number each: `time in ms * 4 + lane`. */

export const packRhythm = ({ at, lane }: RhythmNote): number =>
	at * RHYTHM_LANES + lane;

export const unpackRhythm = (packed: number): RhythmNote => ({
	at: Math.floor(packed / RHYTHM_LANES),
	lane: packed % RHYTHM_LANES,
});
