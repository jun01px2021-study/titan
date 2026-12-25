/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import { movesAlone, pacedEasing } from "@/components/site/paint-pace";

/** What `getKeyframes()` puts on every keyframe, besides the properties. */
const ABOUT = ["offset", "computedOffset", "easing", "composite"];

describe("movesAlone: what may lose its animation off screen (#1459)", () => {
	test("transform and opacity do", () => {
		expect(movesAlone([...ABOUT, "transform", "opacity"])).toBe(true);
		expect(movesAlone([...ABOUT, "rotate", "filter"])).toBe(true);
	});

	test("a colour, a size or a variable beside them does not", () => {
		for (const key of ["color", "width", "marginTop", "--shine"]) {
			expect(movesAlone([...ABOUT, "transform", key])).toBe(false);
		}
	});
});

describe("pacedEasing: endless animations the page paints itself (#1459)", () => {
	test("the graphics card's own are left alone", () => {
		expect(pacedEasing(5000, [...ABOUT, "transform", "opacity"])).toBeNull();
		expect(pacedEasing(40_000, [...ABOUT, "translate"])).toBeNull();
		expect(pacedEasing(5000, ABOUT)).toBeNull();
	});

	test("an item tile's rule changes colour 12 times a second", () => {
		expect(pacedEasing(5000, [...ABOUT, "borderBottomColor"])).toBe(
			"steps(60)"
		);
	});

	test("a moving background: 30 a second, 12 on a long slow loop", () => {
		expect(pacedEasing(7000, [...ABOUT, "backgroundPosition"])).toBe(
			"steps(210)"
		);
		expect(pacedEasing(22_000, [...ABOUT, "backgroundPositionX"])).toBe(
			"steps(264)"
		);
	});

	test("one property the page paints is enough", () => {
		expect(pacedEasing(5000, [...ABOUT, "opacity", "color"])).toBe("steps(60)");
	});

	test("a short loop keeps its own pace", () => {
		expect(pacedEasing(900, [...ABOUT, "backgroundColor"])).toBeNull();
		expect(pacedEasing(Number.NaN, [...ABOUT, "color"])).toBeNull();
	});
});
