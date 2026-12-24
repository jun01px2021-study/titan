/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { gifShape, gifTowards } from "./gif-grid";

test("a GIF keeps its shape, within reason", () => {
	expect(gifShape(300, 200)).toBe(1.5);
	expect(gifShape(2000, 100)).toBe(2.4);
	expect(gifShape(100, 2000)).toBe(0.6);
	expect(gifShape(0, 0)).toBe(1);
});

describe("gifTowards", () => {
	// Two rows: three boxes, then two wide ones. The second row is a rounded
	// pixel uneven.
	const boxes = [
		{ left: 0, top: 0, width: 100 },
		{ left: 104, top: 0, width: 100 },
		{ left: 208, top: 0, width: 100 },
		{ left: 0, top: 90, width: 152 },
		{ left: 156, top: 91, width: 152 },
	];

	test("left and right go through every GIF, across the rows", () => {
		expect(gifTowards("ArrowRight", 2, boxes)).toBe(3);
		expect(gifTowards("ArrowLeft", 3, boxes)).toBe(2);
		expect(gifTowards("ArrowLeft", 0, boxes)).toBeNull();
		expect(gifTowards("ArrowRight", 4, boxes)).toBeNull();
	});

	test("up and down go to the nearest GIF of the next row", () => {
		expect(gifTowards("ArrowDown", 0, boxes)).toBe(3);
		expect(gifTowards("ArrowDown", 2, boxes)).toBe(4);
		expect(gifTowards("ArrowUp", 4, boxes)).toBe(2);
		expect(gifTowards("ArrowUp", 3, boxes)).toBe(0);
	});

	test("there is nothing above the first row and below the last", () => {
		expect(gifTowards("ArrowUp", 1, boxes)).toBeNull();
		expect(gifTowards("ArrowDown", 4, boxes)).toBeNull();
	});

	test("other keys and an unknown place do nothing", () => {
		expect(gifTowards("a", 0, boxes)).toBeNull();
		expect(gifTowards("ArrowDown", 9, boxes)).toBeNull();
	});
});
