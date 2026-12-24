import { describe, expect, test } from "bun:test";

import { hullFit } from "./hull-fit";
import { HULL } from "./layout";

describe("hullFit", () => {
	test("a climber inside the hull keeps the game's own size", () => {
		expect(hullFit(HULL)).toBe(1);
		expect(hullFit({ height: 1.2, radius: 0.3 })).toBe(1);
	});

	test("one that reaches out of it is drawn small enough to fit", () => {
		for (const reach of [
			{ height: 2.6, radius: 0.5 },
			{ height: 1.9, radius: 1.1 },
			{ height: 3, radius: 1.4 },
		]) {
			const scale = hullFit(reach);
			expect(scale).toBeLessThan(1);
			expect(reach.height * scale).toBeLessThanOrEqual(HULL.height + 1e-9);
			expect(reach.radius * scale).toBeLessThanOrEqual(HULL.radius + 1e-9);
		}
	});

	test("a model that could not be measured is not scaled", () => {
		expect(hullFit({ height: 0, radius: 0 })).toBe(1);
	});
});
