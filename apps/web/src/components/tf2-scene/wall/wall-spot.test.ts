import { describe, expect, test } from "bun:test";

import {
	alongWall,
	squareOn,
	type WallHit,
	wallDirections,
	wallsToTry,
} from "./wall-spot";

const hit = (distance: number, normal: WallHit["normal"]): WallHit => ({
	distance,
	normal,
	point: [0, 1.6, 0],
});

test("looks level, all round", () => {
	const directions = wallDirections(4);
	expect(directions).toHaveLength(4);
	for (const [x, y, z] of directions) {
		expect(y).toBe(0);
		expect(Math.hypot(x, z)).toBeCloseTo(1);
	}
});

describe("wallsToTry", () => {
	test("leaves out slopes and walls too near for the camera", () => {
		expect(
			wallsToTry([hit(6, [0, 0.7, 0.7]), hit(1, [0, 0, 1]), hit(9, [1, 0, 0])])
		).toEqual([hit(9, [1, 0, 0])]);
	});

	test("the best distance comes first", () => {
		const walls = wallsToTry([12, 4, 6.5].map((far) => hit(far, [0, 0, 1])));
		expect(walls.map((wall) => wall.distance)).toEqual([6.5, 4, 12]);
	});
});

test("the square lies on the wall, right as you look at it", () => {
	// A wall that faces you along +z: its right is +x.
	expect(alongWall([0, 0, 1])).toEqual([1, 0, -0]);
	const corners = squareOn(hit(6, [0, 0, 1]), 2);
	expect(corners.map(([x, y]) => [x, Number(y.toFixed(2))])).toEqual([
		[-1, 0.6],
		[1, 0.6],
		[-1, 2.6],
		[1, 2.6],
	]);
	for (const [, , z] of corners) {
		expect(z).toBeCloseTo(0);
	}
});
