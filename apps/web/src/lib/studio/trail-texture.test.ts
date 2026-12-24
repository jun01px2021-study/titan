import { describe, expect, test } from "bun:test";

import {
	PATTERNS,
	patternUnits,
	softenSides,
	tintPixels,
	trailTiles,
} from "./trail-texture";

describe("trailTiles", () => {
	test("the copies fill the texture", () => {
		for (const copies of PATTERNS) {
			for (const smooth of [false, true]) {
				const tiles = trailTiles(copies, smooth, 256);
				expect(tiles[0]?.y).toBe(0);
				expect(tiles.reduce((sum, tile) => sum + tile.height, 0)).toBe(256);
			}
		}
	});

	test("smooth has an even number of copies, every other one flipped", () => {
		expect(trailTiles(1, false).map((t) => t.flipped)).toEqual([false]);
		expect(trailTiles(1, true).map((t) => t.flipped)).toEqual([false, true]);
		expect(trailTiles(2, true).map((t) => t.flipped)).toEqual([
			false,
			true,
			false,
			true,
		]);
	});

	test("says how long the pattern is in the game", () => {
		expect(patternUnits(1)).toBe(20);
		expect(patternUnits(2)).toBe(10);
		expect(patternUnits(4)).toBe(5);
	});
});

describe("tintPixels", () => {
	test("white takes the colour, black stays black, see-through stays", () => {
		const pixels = new Uint8ClampedArray([255, 255, 255, 80, 0, 0, 0, 255]);
		tintPixels(pixels, [255, 128, 0], 1);
		expect([...pixels]).toEqual([255, 128, 0, 80, 0, 0, 0, 255]);
	});

	test("strength mixes with the picture's own colours", () => {
		const pixels = new Uint8ClampedArray([255, 255, 255, 255]);
		tintPixels(pixels, [0, 0, 0], 0.5);
		expect(pixels[0]).toBe(128);
		const same = new Uint8ClampedArray([10, 20, 30, 255]);
		tintPixels(same, [255, 0, 0], 0);
		expect([...same]).toEqual([10, 20, 30, 255]);
	});
});

test("softenSides fades the sides and leaves the middle", () => {
	const row = new Uint8ClampedArray(8 * 4).fill(200);
	softenSides(row, 8, 0.5);
	const alpha = Array.from({ length: 8 }, (_, x) => row[x * 4 + 3]);
	expect(alpha).toEqual([50, 150, 200, 200, 200, 200, 150, 50]);
	expect(row[0]).toBe(200);
});
