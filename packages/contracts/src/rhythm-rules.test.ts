// Hold the Beat (#210): what a press hits, what a score pays, and the line
// between a very good player and timing no person can hold.
import { describe, expect, test } from "bun:test";

import {
	RHYTHM_EXACT_MS,
	RHYTHM_LANE_GAP_MS,
	RHYTHM_LEAD_MS,
	RHYTHM_PAYS,
	type RhythmNote,
	type RhythmPress,
	rhythmGrade,
	rhythmPayout,
	rhythmScore,
	rhythmSpread,
	scoreRhythm,
} from "./rhythm-rules";

/** Always the same numbers from 0 to 1 for a seed (Park and Miller). */
function seeded(seed: number): () => number {
	let state = seed;
	return () => {
		state = (state * 48_271) % 2_147_483_647;
		return state / 2_147_483_647;
	};
}

/** About a hundred notes at 118 beats a minute. */
const NOTES: RhythmNote[] = Array.from({ length: 100 }, (_, i) => ({
	at: RHYTHM_LEAD_MS + Math.round((i * 1.5 * 30_000) / 118),
	lane: (i * 3) % 4,
}));

interface Player {
	/** Milliseconds every hit is late. */
	late?: number;
	/** Share of notes not pressed at all. */
	misses?: number;
	/** The clock of the browser goes in steps of so many ms. */
	step?: number;
	/** Standard deviation of the hits, in ms. */
	wobble: number;
}

function play(
	{ late = 0, misses = 0, step = 1, wobble }: Player,
	random: () => number
): RhythmPress[] {
	return NOTES.flatMap(({ at, lane }) => {
		const bell =
			Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
		const pressed = at + late + wobble * bell;
		return random() < misses
			? []
			: [{ at: Math.round(Math.ceil(pressed / step) * step), lane }];
	});
}

const rounds = (player: Player, count = 400) => {
	const random = seeded(210);
	return Array.from({ length: count }, () =>
		scoreRhythm(NOTES, play(player, random))
	);
};
const share = <T>(list: readonly T[], is: (one: T) => boolean) =>
	list.filter(is).length / list.length;

describe("a press and its note", () => {
	test("Perfect to 45 ms, Good to 90 ms, both early and late", () => {
		expect([0, 45, -45].map(rhythmGrade)).toEqual([
			"perfect",
			"perfect",
			"perfect",
		]);
		expect([46, -46, 90, -90].map(rhythmGrade)).toEqual([
			"good",
			"good",
			"good",
			"good",
		]);
		expect([91, -91].map(rhythmGrade)).toEqual(["missed", "missed"]);
	});

	test("only the own lane counts, and each note once", () => {
		const notes = [
			{ at: 5000, lane: 1 },
			{ at: 5000 + RHYTHM_LANE_GAP_MS, lane: 1 },
		];
		const result = scoreRhythm(notes, [
			{ at: 5010, lane: 1 },
			{ at: 5020, lane: 1 },
			{ at: 5000, lane: 2 },
		]);
		expect(result).toMatchObject({ extra: 2, good: 0, missed: 1, perfect: 1 });
		expect(result.offsets).toEqual([10, null]);
	});

	test("a missed note does not take the press of the next one", () => {
		const notes = [
			{ at: 5000, lane: 0 },
			{ at: 5400, lane: 0 },
		];
		expect(scoreRhythm(notes, [{ at: 5390, lane: 0 }]).offsets).toEqual([
			null,
			-10,
		]);
	});

	test("the order the presses arrive in does not matter", () => {
		const presses = play({ wobble: 20 }, seeded(3));
		expect(scoreRhythm(NOTES, [...presses].reverse())).toEqual(
			scoreRhythm(NOTES, presses)
		);
	});
});

describe("the score", () => {
	test("a Good is half a note and an extra press costs a quarter", () => {
		const none = { extra: 0, good: 0, missed: 0, perfect: 0 };
		expect(rhythmScore(none)).toBe(0);
		expect(rhythmScore({ ...none, perfect: 10 })).toBe(1000);
		expect(rhythmScore({ ...none, good: 10 })).toBe(500);
		expect(rhythmScore({ ...none, extra: 4, perfect: 10 })).toBe(900);
		expect(rhythmScore({ ...none, extra: 99, good: 10 })).toBe(0);
	});

	test("hitting every key all the time pays nothing", () => {
		const presses = Array.from({ length: 600 }, (_, i) => ({
			at: RHYTHM_LEAD_MS + Math.floor(i / 4) * 260,
			lane: i % 4,
		}));
		const { score } = scoreRhythm(NOTES, presses);
		expect(rhythmPayout(50, score, false)).toBe(0);
	});
});

describe("the payout", () => {
	test("the steps are exactly the ones on the page", () => {
		const paid = [599, 600, 799, 800, 899, 900, 969, 970, 1000].map((score) =>
			rhythmPayout(40, score, false)
		);
		expect(paid).toEqual([0, 20, 20, 40, 40, 50, 50, 60, 60]);
		expect(RHYTHM_PAYS.map((step) => step.percent)).toEqual([
			150, 125, 100, 50,
		]);
	});

	test("parts of a coin are not paid, and never more than the stake with a limit", () => {
		expect(rhythmPayout(1, 600, false)).toBe(0);
		expect(rhythmPayout(1, 1000, false)).toBe(1);
		expect(rhythmPayout(40, 1000, true)).toBe(40);
		expect(rhythmPayout(40, 700, true)).toBe(20);
	});

	test("over players of all kinds the average is below the stake", () => {
		const average = (player: Player) => {
			const all = rounds(player);
			return (
				all.reduce((sum, r) => sum + rhythmPayout(100, r.score, false), 0) /
				all.length
			);
		};
		const poor = average({ misses: 0.25, wobble: 60 });
		const normal = average({ late: 10, misses: 0.08, wobble: 40 });
		const good = average({ misses: 0.01, wobble: 18 });
		expect(poor).toBeLessThan(10);
		expect(normal).toBeGreaterThan(poor);
		expect(normal).toBeLessThan(90);
		expect(good).toBeGreaterThan(100);
		expect((poor + 2 * normal + good) / 4).toBeLessThan(100);
	});
});

describe("timing no person can hold", () => {
	test("a very good player is not hit by it, however the browser counts time", () => {
		for (const player of [
			{ late: 12, misses: 0.01, wobble: 8 },
			{ late: -20, wobble: 10 },
			{ step: 5, wobble: 8 },
			{ step: 1000 / 60, wobble: 8 },
			{ misses: 0.6, wobble: 9 },
		]) {
			expect(share(rounds(player), (r) => r.tooExact)).toBe(0);
		}
		// The steadiest hands there are: a few milliseconds.
		expect(share(rounds({ wobble: 6 }), (r) => r.tooExact)).toBe(0);
	});

	test("a script is, also with a steady delay and a little noise", () => {
		for (const player of [
			{ wobble: 0 },
			{ late: 30, wobble: 0 },
			{ late: 30, misses: 0.1, wobble: 2 },
		]) {
			const all = rounds(player);
			expect(share(all, (r) => r.tooExact)).toBe(1);
			for (const { score, tooExact } of all) {
				expect(rhythmPayout(50, score, tooExact)).toBeLessThanOrEqual(50);
			}
		}
	});

	test("few hits say nothing", () => {
		expect(rhythmSpread(Array.from({ length: 29 }, () => 0))).toBeNull();
		expect(rhythmSpread(Array.from({ length: 30 }, () => 7))).toBe(0);
		expect(RHYTHM_EXACT_MS).toBeGreaterThan(0);
	});
});
