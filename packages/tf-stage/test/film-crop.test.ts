import { describe, expect, test } from "bun:test";

import {
	FILM_COLUMNS,
	filmPlan,
	type HeadMoment,
	headCrops,
	soften,
} from "../src/film-crop";
import { stillMoment } from "../src/merc-film";

const TALL = 1000;

/** A head 160 wide at (x, y), upright over its chest. */
const headAt = (
	x: number,
	y: number,
	hands: HeadMoment["hands"] = []
): HeadMoment => ({
	box: { bottom: y + 80, left: x - 80, right: x + 80, top: y - 80 },
	chest: { x, y: y + 200 },
	hands,
	head: { x, y: y + 40 },
});

const many = (moment: (index: number) => HeadMoment) =>
	Array.from({ length: 48 }, (_, index) => moment(index));

const cropsOf = (moments: HeadMoment[]) =>
	headCrops(moments, { loops: true, perSecond: 12, tall: TALL });

describe("the square around the head of a moving avatar", () => {
	test("one who stands still has the square of the still picture", () => {
		const crops = cropsOf(many(() => headAt(500, 200)));
		const [first] = crops;
		expect(first?.side).toBeCloseTo(TALL * 0.46);
		// Room over the hat, the head in the middle, his shoulders in view.
		expect((first?.x ?? 0) + (first?.side ?? 0) / 2).toBeCloseTo(500);
		expect(first?.y).toBeGreaterThan(0);
		expect(first?.y).toBeLessThan(120);
		for (const crop of crops) {
			expect(crop.x).toBeCloseTo(first?.x ?? 0);
			expect(crop.y).toBeCloseTo(first?.y ?? 0);
		}
	});

	test("the head is in it all the time, also in a jump or a spin", () => {
		const wild = many((index) =>
			headAt(
				500 + 300 * Math.sin(index / 2),
				index % 12 === 0 ? 100 : 500 + 200 * Math.cos(index)
			)
		);
		const crops = cropsOf(wild);
		expect(new Set(crops.map(({ side }) => side)).size).toBe(1);
		for (const [index, { side, x, y }] of crops.entries()) {
			const box = wild[index]?.box;
			expect(x).toBeLessThanOrEqual(box?.left ?? 0);
			expect(y).toBeLessThanOrEqual(box?.top ?? 0);
			expect(x + side).toBeGreaterThanOrEqual(box?.right ?? 0);
			expect(y + side).toBeGreaterThanOrEqual(box?.bottom ?? 0);
			// Round avatars: the head is in the circle as well.
			const away = Math.hypot(
				x + side / 2 - ((box?.left ?? 0) + (box?.right ?? 0)) / 2,
				y + side / 2 - ((box?.top ?? 0) + (box?.bottom ?? 0)) / 2
			);
			expect(away + 80).toBeLessThanOrEqual(side * 0.42 + 0.001);
		}
	});

	test("hands held up make it wider, up to a limit", () => {
		const usual = cropsOf(many(() => headAt(500, 300)))[0]?.side ?? 0;
		const sideWith = (reach: number) =>
			cropsOf(many(() => headAt(500, 300, [{ x: 500 + reach, y: 300 }])))[0]
				?.side ?? 0;
		expect(sideWith(100)).toBe(usual);
		expect(sideWith(220)).toBeGreaterThan(usual);
		expect(sideWith(900)).toBeCloseTo(TALL * 0.68);
	});

	test("a hat larger than the square makes the square larger", () => {
		const huge = headAt(500, 500);
		huge.box = { bottom: 900, left: 100, right: 900, top: 100 };
		expect(cropsOf([huge])[0]?.side).toBeGreaterThan(800);
	});
});

describe("soften", () => {
	test("keeps a steady value and evens out a jolt", () => {
		expect(soften([5, 5, 5, 5], 2, true).map(Math.round)).toEqual([5, 5, 5, 5]);
		const jolt = soften([0, 0, 0, 10, 0, 0, 0], 1, false);
		expect(Math.max(...jolt)).toBeLessThan(5);
		expect(soften([7], 2, false)).toEqual([7]);
	});

	test("a loop goes on past its end", () => {
		const loop = soften([10, 0, 0, 0, 0, 0], 1, true);
		expect(loop[5]).toBeCloseTo(loop[1] ?? 0);
	});
});

describe("filmPlan", () => {
	test("a film has whole rows and its length in tenths of a second", () => {
		for (const duration of [0.4, 1, 2.37, 4.05, 7.99, 8]) {
			const { blend, frames, moments, ms } = filmPlan(duration);
			expect(blend).toBe(0);
			expect(frames % FILM_COLUMNS).toBe(0);
			expect(frames).toBeGreaterThanOrEqual(16);
			expect(frames).toBeLessThanOrEqual(96);
			expect(moments).toHaveLength(frames);
			expect(ms % 100).toBe(0);
			expect(ms).toBeGreaterThanOrEqual(1000);
			expect(ms).toBeLessThanOrEqual(8000);
			expect(Math.max(...moments)).toBeLessThan(duration);
		}
	});

	test("a long clip is cut and goes over into its start", () => {
		const { blend, frames, moments, ms } = filmPlan(20);
		expect({ blend, frames, ms }).toEqual({ blend: 4, frames: 96, ms: 8000 });
		expect(moments).toHaveLength(100);
	});
});

describe("stillMoment", () => {
	test("is a moment with his face to the viewer", () => {
		const facing = Array.from({ length: 48 }, (_, index) =>
			index >= 30 && index < 40 ? 1 : -1
		);
		const at = stillMoment(facing, 0, 48);
		expect(facing[at]).toBe(1);
	});

	test("one who never looks still has one", () => {
		const facing = [-0.9, -0.2, -0.8];
		expect(stillMoment(facing, 0, 3)).toBe(1);
	});
});
