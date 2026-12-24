import { describe, expect, test } from "bun:test";

import {
	alongWall,
	bestSeen,
	squareOn,
	VIEW_DISTANCE,
	viewFrom,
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

test("the camera stands before the wall, a step to the side", () => {
	const [x, y, z] = viewFrom(hit(6, [0, 0, 1]));
	expect(x).toBeCloseTo(0.7);
	expect(y).toBeCloseTo(1.7);
	expect(z).toBeCloseTo(VIEW_DISTANCE);
});

describe("bestSeen", () => {
	const walls = [6, 5, 4, 3].map((far) => hit(far, [0, 0, 1]));
	const counts = new Map([
		[6, 3],
		[5, 12],
		[4, 12],
		[3, 7],
	]);
	const count = (wall: WallHit) => counts.get(wall.distance) ?? 0;

	test("passes a wall with something in front of it", () => {
		expect(bestSeen(walls, count, 12)?.distance).toBe(5);
	});

	test("takes the one that shows most when none shows all", () => {
		expect(bestSeen(walls.slice(2), count, 13)?.distance).toBe(4);
	});

	test("no walls, no wall", () => {
		expect(bestSeen([], count, 12)).toBeNull();
	});
});
