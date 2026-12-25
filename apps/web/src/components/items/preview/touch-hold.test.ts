import { describe, expect, test } from "bun:test";

import { holdCard, staysHeld } from "./touch-hold";

const LEAVE = "trigger-hover";

describe("a card opened by a long press", () => {
	test("stays when the browser's own mouse events leave the picture", () => {
		holdCard();
		expect(staysHeld(true, "imperative-action")).toBe(false);
		expect(staysHeld(false, LEAVE)).toBe(true);
		expect(staysHeld(false, LEAVE)).toBe(true);
	});

	test("closes on a tap outside, and the next one follows the mouse", () => {
		holdCard();
		expect(staysHeld(false, "outside-press")).toBe(false);
		expect(staysHeld(false, LEAVE)).toBe(false);
	});

	test("ends when a mouse opens another picture's card", () => {
		holdCard();
		expect(staysHeld(true, LEAVE)).toBe(false);
		expect(staysHeld(false, LEAVE)).toBe(false);
	});
});
