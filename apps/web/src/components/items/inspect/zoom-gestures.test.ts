/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { createPinch, wheelFactor } from "./zoom-gestures";

describe("the wheel", () => {
	const wheel = (deltaY: number, deltaMode = 0, ctrlKey = false) =>
		wheelFactor({ ctrlKey, deltaMode, deltaY });

	test("up goes in, down goes out, and the two undo each other", () => {
		expect(wheel(-100)).toBeGreaterThan(1);
		expect(wheel(100)).toBeLessThan(1);
		expect(wheel(100) * wheel(-100)).toBeCloseTo(1);
		expect(wheel(0)).toBe(1);
	});

	test("a wheel that counts in lines zooms as far as one in pixels", () => {
		expect(wheel(-3, 1)).toBeCloseTo(wheel(-48));
	});

	test("a trackpad pinch goes further for the same movement", () => {
		expect(wheel(-5, 0, true)).toBeGreaterThan(wheel(-5));
	});
});

describe("two fingers", () => {
	test("one finger never zooms", () => {
		const pinch = createPinch();
		pinch.down(1, 0, 0);
		expect(pinch.active()).toBe(false);
		expect(pinch.move(1, 50, 0)).toBeNull();
	});

	test("twice as far apart is twice as large", () => {
		const pinch = createPinch();
		pinch.down(1, 0, 0);
		pinch.down(2, 100, 0);
		expect(pinch.active()).toBe(true);
		expect(pinch.move(2, 200, 0)).toBeCloseTo(2);
		// From where they are now, not from where they landed.
		expect(pinch.move(2, 100, 0)).toBeCloseTo(0.5);
	});

	test("a third finger changes nothing, a lifted one ends it", () => {
		const pinch = createPinch();
		pinch.down(1, 0, 0);
		pinch.down(2, 100, 0);
		expect(pinch.down(3, 300, 0)).toBe(false);
		expect(pinch.move(3, 500, 0)).toBeNull();
		pinch.up(1);
		expect(pinch.active()).toBe(false);
		expect(pinch.move(2, 400, 0)).toBeNull();
	});
});
