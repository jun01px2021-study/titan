// Where the card picture puts a nameplate's blend and a player's own picture
// (#1630): as CSS does on the website.
import { describe, expect, test } from "bun:test";

import { blendEnds, coverBox } from "./thumbnail-piece";

const BOX = { h: 100, w: 300, x: 0, y: 0 };

describe("blendEnds", () => {
	test("90 degrees runs from left to right", () => {
		const { from, to } = blendEnds(90, BOX);
		expect(from.x).toBeCloseTo(0);
		expect(from.y).toBeCloseTo(50);
		expect(to.x).toBeCloseTo(300);
	});

	test("0 degrees runs upwards", () => {
		const { from, to } = blendEnds(0, BOX);
		expect(from.y).toBeCloseTo(100);
		expect(to.y).toBeCloseTo(0);
	});
});

describe("coverBox", () => {
	const picture = { height: 300, width: 300 };

	test("covers the strip, moved up and down as it was cut", () => {
		expect(coverBox(picture, { x: 50, y: 0, zoom: 1 }, BOX)).toEqual({
			h: 300,
			w: 300,
			x: 0,
			y: 0,
		});
		expect(coverBox(picture, { x: 50, y: 100, zoom: 1 }, BOX).y).toBe(-200);
	});

	test("a zoomed picture leaves no gap", () => {
		const at = coverBox(picture, { x: 100, y: 50, zoom: 2 }, BOX);
		expect(at.x + at.w).toBe(300);
		expect(at.y).toBe(-250);
	});
});
