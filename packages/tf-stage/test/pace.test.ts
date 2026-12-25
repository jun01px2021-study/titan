import { describe, expect, test } from "bun:test";

import { createPace, type Pace } from "../src/pace";

/** Runs `seconds` of frames `gap` apart; how many of them were drawn. */
function run(pace: Pace, gap: number, seconds: number, needed = false) {
	let drawn = 0;
	for (let i = Math.round(seconds / gap); i > 0; i -= 1) {
		if (pace.step(gap, needed) !== null) {
			drawn += 1;
		}
	}
	return drawn;
}

/** A pace, and every sharpness it asked for. */
function paced() {
	const asked: number[] = [];
	return { asked, pace: createPace((most) => asked.push(most)) };
}

describe("the pace of a moving picture", () => {
	test("a device that keeps up draws every frame, as sharp as ever", () => {
		for (const fps of [30, 60, 144]) {
			const { asked, pace } = paced();
			expect(run(pace, 1 / fps, 20)).toBe(fps * 20);
			expect(asked).toEqual([]);
		}
	});

	test("a few hiccups while a page loads change nothing", () => {
		const { asked, pace } = paced();
		for (let i = 0; i < 6; i += 1) {
			run(pace, 0.4, 0.8);
			run(pace, 1 / 60, 1);
		}
		expect(asked).toEqual([]);
		expect(run(pace, 1 / 60, 1)).toBe(60);
	});

	test("nor does a tab that was hidden for an hour", () => {
		const { asked, pace } = paced();
		run(pace, 1 / 60, 3);
		expect(pace.step(3600, false)).toBe(0.1);
		run(pace, 1 / 60, 3);
		expect(asked).toEqual([]);
	});

	test("a slow device draws less often and less sharp", () => {
		const { asked, pace } = paced();
		run(pace, 1 / 18, 2.5);
		expect(asked).toEqual([1]);
		expect(run(pace, 1 / 60, 2)).toBeLessThanOrEqual(32);
	});

	test("still slow after that, it holds still", () => {
		const { asked, pace } = paced();
		expect(pace.holds()).toBe(false);
		run(pace, 1 / 18, 6);
		expect(pace.holds()).toBe(true);
		expect(run(pace, 1 / 60, 5)).toBe(0);
		expect(asked).toEqual([1]);
	});

	test("a device that stands nearly still holds still at once", () => {
		const { asked, pace } = paced();
		run(pace, 1, 6);
		expect(asked).toEqual([1]);
		expect(run(pace, 1, 5)).toBe(0);
	});

	test("what has to change is always drawn", () => {
		const { pace } = paced();
		run(pace, 1, 6);
		expect(run(pace, 1 / 60, 1, true)).toBe(60);
	});

	test("skipped time is not lost, but never more than a tenth at once", () => {
		const { pace } = paced();
		run(pace, 1 / 18, 2.5);
		pace.step(1 / 60, true);
		expect(pace.step(0.03, false)).toBeNull();
		expect(pace.step(0.04, false)).toBeCloseTo(0.07, 5);
		run(pace, 1, 12);
		expect(pace.step(1 / 60, true)).toBe(0.1);
	});

	test("it tries again after a long smooth while, once", () => {
		const { asked, pace } = paced();
		run(pace, 1 / 18, 2.5);
		run(pace, 1 / 60, 35);
		expect(asked).toEqual([1, 2]);
		run(pace, 1 / 18, 3.5);
		run(pace, 1 / 60, 90);
		expect(asked).toEqual([1, 2, 1]);
	});
});
