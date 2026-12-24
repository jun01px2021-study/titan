import { describe, expect, test } from "bun:test";

import {
	type Crop,
	drawPlan,
	keptRect,
	MAX_ZOOM,
	panCrop,
	START_CROP,
	scaled,
	shapedLike,
	shapeSize,
	wholeRect,
} from "./crop";

const WIDE = { height: 1080, width: 1920 };
const SQUARE = { height: 256, width: 256 };

describe("keptRect", () => {
	test("fills a square from the middle of a wide video", () => {
		expect(keptRect(WIDE, SQUARE, START_CROP)).toEqual({
			height: 1080,
			width: 1080,
			x: 420,
			y: 0,
		});
	});

	test("zoom keeps a smaller part, up to the limit", () => {
		const at = (zoom: number) =>
			keptRect(WIDE, SQUARE, { ...START_CROP, zoom }).width;
		expect(at(2)).toBe(540);
		expect(at(100)).toBe(1080 / MAX_ZOOM);
		expect(at(0)).toBe(1080);
	});

	test("never reads outside the source", () => {
		for (const x of [-1, 0, 0.3, 1, 2]) {
			for (const zoom of [1, 3, 6]) {
				const crop: Crop = { fit: "fill", x, y: x, zoom };
				const kept = keptRect(WIDE, { height: 480, width: 270 }, crop);
				expect(kept.x).toBeGreaterThanOrEqual(0);
				expect(kept.y).toBeGreaterThanOrEqual(0);
				expect(kept.x + kept.width).toBeLessThanOrEqual(1920.001);
				expect(kept.y + kept.height).toBeLessThanOrEqual(1080.001);
			}
		}
	});
});

test("the whole picture is centred with see-through sides", () => {
	expect(wholeRect(WIDE, SQUARE)).toEqual({
		height: 144,
		width: 256,
		x: 0,
		y: 56,
	});
	const plan = drawPlan(WIDE, SQUARE, { ...START_CROP, fit: "whole", zoom: 4 });
	expect(plan.from).toEqual({ ...WIDE, x: 0, y: 0 });
	expect(plan.to.height).toBe(144);
});

describe("panCrop", () => {
	test("the picture follows the finger", () => {
		// 1080 of 1920 wide is kept: a quarter of it is 270 of the 840 to spare.
		const next = panCrop(START_CROP, WIDE, SQUARE, { x: 0.25, y: 0 });
		expect(next.x).toBeCloseTo(0.5 - 270 / 840);
	});

	test("stops at the edges", () => {
		expect(panCrop(START_CROP, WIDE, SQUARE, { x: 9, y: 0 }).x).toBe(0);
		expect(panCrop(START_CROP, WIDE, SQUARE, { x: -9, y: 0 }).x).toBe(1);
	});

	test("stays where there is no room", () => {
		expect(panCrop(START_CROP, WIDE, SQUARE, { x: 0, y: 0.4 }).y).toBe(0.5);
	});
});

test("sizes are even and keep the shape", () => {
	expect(shapedLike(WIDE, 480)).toEqual({ height: 270, width: 480 });
	expect(shapedLike({ height: 333, width: 1 }, 480)).toEqual({
		height: 480,
		width: 2,
	});
	expect(scaled({ height: 270, width: 480 }, 0.55)).toEqual({
		height: 148,
		width: 264,
	});
});

describe("shapeSize", () => {
	test("each shape of a large video", () => {
		expect(shapeSize("wide", WIDE, 480)).toEqual({ height: 270, width: 480 });
		expect(shapeSize("tall", WIDE, 480)).toEqual({ height: 480, width: 270 });
		expect(shapeSize("square", WIDE, 480)).toEqual({
			height: 360,
			width: 360,
		});
		expect(shapeSize("source", { height: 1000, width: 500 }, 480)).toEqual({
			height: 480,
			width: 240,
		});
	});

	test("a small video is not blown up", () => {
		expect(shapeSize("source", { height: 100, width: 200 }, 480)).toEqual({
			height: 100,
			width: 200,
		});
	});
});
