/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import {
	canvasFor,
	FLAME_GAP_MS,
	flameDue,
	flameGap,
	flameSeed,
	flameWanted,
	packSheets,
	sharePictures,
} from "@/components/streaks/flame-share";

const LOOK = { height: 1, power: 1, sparks: 0, speed: 1 };

const flame = (width: number, height: number, seed = 1, red = 1) => ({
	canvas: { height, width },
	color: [red, 0, 0],
	look: LOOK,
	seed,
});

describe("how often the flames are drawn", () => {
	test("30 times a second, less with many in sight", () => {
		expect(flameGap(1, 0)).toBe(FLAME_GAP_MS);
		expect(flameGap(16, 0)).toBe(FLAME_GAP_MS);
		expect(flameGap(17, 0)).toBeCloseTo(50);
		expect(flameGap(33, 0)).toBeCloseTo(1000 / 15);
	});

	test("a slow device spends a tenth of its time on them, no more", () => {
		expect(flameGap(1, 8)).toBe(80);
		expect(flameGap(1, 900)).toBe(200);
	});

	test("a frame a moment early counts, so 30 does not become 20", () => {
		expect(flameDue(1030, 1000, FLAME_GAP_MS)).toBe(true);
		expect(flameDue(1016, 1000, FLAME_GAP_MS)).toBe(false);
	});
});

describe("flameWanted", () => {
	const page = { hidden: false, still: false };

	test("only in sight and in a tab that shows", () => {
		const settled = false;
		expect(flameWanted({ settled, visible: true }, page)).toBe(true);
		expect(flameWanted({ settled, visible: false }, page)).toBe(false);
		expect(
			flameWanted({ settled, visible: true }, { hidden: true, still: false })
		).toBe(false);
	});

	test("reduced motion: one still picture, then nothing", () => {
		const still = { hidden: false, still: true };
		expect(flameWanted({ settled: false, visible: true }, still)).toBe(true);
		expect(flameWanted({ settled: true, visible: true }, still)).toBe(false);
	});
});

describe("one picture for the flames that look the same", () => {
	test("neighbours burn differently, every fourth may share", () => {
		const seeds = [0, 1, 2, 3].map(flameSeed);
		expect(new Set(seeds).size).toBe(4);
		expect(flameSeed(4)).toBe(flameSeed(0));
	});

	test("same size, colour and seed share; the rest do not", () => {
		const a = flame(40, 50);
		const b = flame(40, 50);
		const others = [flame(41, 50), flame(40, 50, 2), flame(40, 50, 1, 0.5)];
		const pictures = sharePictures([a, ...others, b]);
		expect(pictures).toHaveLength(4);
		expect(pictures[0]?.all).toEqual([a, b]);
		expect(pictures[0]).toMatchObject({ height: 50, width: 40 });
	});

	test("a canvas without a size has no picture", () => {
		expect(sharePictures([flame(0, 0), flame(0, 50)])).toEqual([]);
	});
});

describe("packSheets", () => {
	test("nothing overlaps and nothing sticks out", () => {
		const items = [30, 60, 45, 60, 20, 100].map((side) => ({
			height: side,
			width: side,
		}));
		const sheets = packSheets(items, 128);
		expect(sheets.flatMap(({ cells }) => cells)).toHaveLength(items.length);
		for (const { cells, height, width } of sheets) {
			expect(Math.max(height, width)).toBeLessThanOrEqual(128);
			for (const [i, a] of cells.entries()) {
				expect(a.x + a.item.width).toBeLessThanOrEqual(width);
				expect(a.y + a.item.height).toBeLessThanOrEqual(height);
				for (const b of cells.slice(i + 1)) {
					const apart =
						a.x + a.item.width <= b.x ||
						b.x + b.item.width <= a.x ||
						a.y + a.item.height <= b.y ||
						b.y + b.item.height <= a.y;
					expect(apart).toBe(true);
				}
			}
		}
	});

	test("what does not fit goes on a second sheet", () => {
		const item = { height: 100, width: 100 };
		expect(packSheets([item, item], 128)).toHaveLength(2);
		expect(packSheets([], 128)).toEqual([]);
	});

	test("a picture bigger than a sheet has one to itself", () => {
		const big = { height: 300, width: 300 };
		const [sheet] = packSheets([big], 128);
		expect(sheet).toMatchObject({ height: 300, width: 300 });
	});
});

describe("canvasFor: the shared canvas seldom changes size", () => {
	test("grows in steps, and stays while the pictures fit", () => {
		const grown = canvasFor(
			{ height: 0, width: 0 },
			{ height: 70, width: 100 }
		);
		expect(grown).toEqual({ height: 128, width: 128 });
		expect(canvasFor(grown, { height: 120, width: 120 })).toBe(grown);
	});

	test("shrinks when most of it is empty", () => {
		expect(
			canvasFor({ height: 1024, width: 1024 }, { height: 60, width: 60 })
		).toEqual({ height: 64, width: 64 });
	});
});
