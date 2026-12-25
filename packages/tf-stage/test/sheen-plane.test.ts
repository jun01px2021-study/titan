import { describe, expect, test } from "bun:test";

import { sheenPlane, sheenUvs } from "../src/sheen-plane";

/** Two opposite corners of a model this wide (x), high (y) and long (z). */
const box = (width: number, height: number, length: number) =>
	new Float32Array([-1, -2, -3, width - 1, height - 2, length - 3]);

describe("the plane a sheen lies on", () => {
	test("a long weapon has it along its length, seen from the side", () => {
		expect(sheenPlane([box(2, 4, 10)])).toEqual({
			from: [-3, -2],
			size: [10, 4],
			u: 2,
			v: 1,
		});
	});

	test("a wide one is measured one way and laid the other, as in the game", () => {
		expect(sheenPlane([box(20, 4, 10)])).toEqual({
			from: [-1, -3],
			size: [20, 10],
			u: 2,
			v: 0,
		});
	});

	test("a tall one has it along its height", () => {
		expect(sheenPlane([box(2, 30, 10)])).toEqual({
			from: [-2, -1],
			size: [30, 2],
			u: 1,
			v: 0,
		});
	});

	test("all parts of a weapon share one", () => {
		const plane = sheenPlane([box(2, 4, 10), new Float32Array([0, 0, 27])]);
		expect(plane.size).toEqual([30, 4]);
	});

	test("a flat model has no side of length zero", () => {
		expect(sheenPlane([new Float32Array([0, 0, 0, 0, 0, 5])]).size).toEqual([
			5, 1,
		]);
	});
});

test("the picture's top left corner is the lowest end and the top", () => {
	const corners = box(2, 4, 10);
	const uvs = sheenUvs(corners, sheenPlane([corners]));
	expect(Array.from(uvs)).toEqual([0, 1, 1, 0]);
});
