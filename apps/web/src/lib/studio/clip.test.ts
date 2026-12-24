import { describe, expect, test } from "bun:test";
import { MEDIA_UPLOAD_LIMITS } from "@hype/contracts/media-uploads";

import {
	bestCut,
	CLIP_MAX_BYTES,
	CLIP_RULES,
	clipLimits,
	firstCut,
	frameDifference,
	frameTimes,
	GIF_RUNGS,
	guessBytes,
	motionTimes,
	SPRITE_RULES,
	trialTimes,
	WEBP_RUNGS,
} from "./clip";

describe("limits", () => {
	test("the first cut fits the kind and the video", () => {
		expect(firstCut(CLIP_RULES, 60_000)).toEqual({ length: 6000, start: 0 });
		expect(firstCut(SPRITE_RULES, 60_000)).toEqual({ length: 2000, start: 0 });
		expect(firstCut(CLIP_RULES, 1500)).toEqual({ length: 1500, start: 0 });
		// Shorter than the shortest cut: all of it.
		expect(firstCut(CLIP_RULES, 120)).toEqual({ length: 120, start: 0 });
	});

	test("the file stays under the upload limit", () => {
		expect(CLIP_MAX_BYTES).toBeLessThan(MEDIA_UPLOAD_LIMITS.animatedBytes);
	});

	test("each way to write the file is smaller than the one before", () => {
		for (const rungs of [WEBP_RUNGS, GIF_RUNGS]) {
			const cost = rungs.map((r) => r.fps * r.scale * r.scale * r.quality);
			expect(cost).toEqual([...cost].sort((a, b) => b - a));
			expect(new Set(cost).size).toBe(cost.length);
		}
	});
});

describe("frameTimes", () => {
	test("spreads the frames over the cut and stays inside it", () => {
		const times = frameTimes({ length: 1000, start: 2000 }, 10);
		expect(times).toHaveLength(10);
		expect(times[0]).toBe(2050);
		expect(times.at(-1)).toBe(2950);
	});

	test("always takes one frame", () => {
		expect(frameTimes({ length: 20, start: 0 }, 10)).toEqual([10]);
	});
});

describe("motion", () => {
	test("looks at a bounded number of frames", () => {
		expect(motionTimes(3_600_000)).toHaveLength(72);
		expect(motionTimes(1000)).toHaveLength(4);
		expect(motionTimes(100)).toHaveLength(2);
		expect(Math.max(...motionTimes(100))).toBeLessThan(100);
	});

	test("measures the colours and leaves see-through alone", () => {
		const black = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255]);
		const white = new Uint8ClampedArray([255, 255, 255, 0, 255, 255, 255, 0]);
		expect(frameDifference(black, black)).toBe(0);
		expect(frameDifference(black, white)).toBe(255);
		expect(frameDifference(black, new Uint8ClampedArray())).toBe(0);
	});
});

describe("bestCut", () => {
	const times = motionTimes(20_000);
	const limits = clipLimits(CLIP_RULES, 20_000);

	test("finds the moving part", () => {
		const motion = times
			.slice(1)
			.map((at) => (at > 11_000 && at < 14_000 ? 30 : 1));
		const cut = bestCut(times, motion, 4000, limits);
		expect(cut.length).toBe(4000);
		expect(cut.start).toBeLessThanOrEqual(11_000);
		expect(cut.start + cut.length).toBeGreaterThanOrEqual(13_500);
	});

	test("a still video starts at its start", () => {
		expect(
			bestCut(
				times,
				times.slice(1).map(() => 0),
				4000,
				limits
			).start
		).toBe(0);
	});

	test("one scene change does not beat steady movement", () => {
		const motion = times.slice(1).map((at, i) => {
			if (i === 3) {
				return 200;
			}
			return at > 12_000 && at < 16_000 ? 12 : 0;
		});
		expect(bestCut(times, motion, 4000, limits).start).toBeGreaterThan(9000);
	});

	test("stays inside the video", () => {
		const motion = times.slice(1).map((_, i) => i);
		const cut = bestCut(times, motion, 9000, limits);
		expect(cut.start + cut.length).toBeLessThanOrEqual(20_000);
		expect(bestCut([], [], 9000, limits)).toEqual({ length: 9000, start: 0 });
	});
});

describe("guessing the size", () => {
	test("counts every frame, with room to spare", () => {
		const cut = { length: 10_000, start: 0 };
		expect(guessBytes([1000, 3000], cut, 10)).toBe(224_000);
		expect(guessBytes([], cut, 10)).toBe(0);
	});

	test("tries a few frames inside the cut", () => {
		const tried = trialTimes({ length: 1000, start: 500 });
		expect(tried).toHaveLength(5);
		expect(tried[0]).toBe(600);
		expect(trialTimes({ length: 100, start: 0 })).toEqual([50]);
	});
});
