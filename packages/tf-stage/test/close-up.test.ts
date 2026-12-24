import { describe, expect, test } from "bun:test";

import { createCloseUp } from "../src/close-up";

const FRAME = 1 / 60;

describe("createCloseUp", () => {
	test("goes in, stops there, and comes back out", () => {
		const camera = createCloseUp(false);
		expect(camera.step(FRAME)).toBe(false);
		camera.set(true);
		let last = camera.near();
		while (camera.step(FRAME)) {
			expect(camera.near()).toBeGreaterThan(last);
			last = camera.near();
		}
		expect(camera.near()).toBe(1);
		camera.set(false);
		expect(camera.step(FRAME)).toBe(true);
		expect(camera.near()).toBeLessThan(1);
		while (camera.step(FRAME)) {
			// On its way out.
		}
		expect(camera.near()).toBe(0);
	});

	test("holding still, it is there at once", () => {
		const camera = createCloseUp(true);
		camera.set(true);
		expect(camera.near()).toBe(1);
		expect(camera.step(FRAME)).toBe(false);
	});
});
