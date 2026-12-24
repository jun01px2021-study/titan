import { describe, expect, test } from "bun:test";

import { reelParts, stillFrame } from "./pose-reel";

describe("the moments a tile shows", () => {
	test("a held pose, and one that does not move, has one", () => {
		expect(reelParts(0, true)).toEqual([0]);
		expect(reelParts(3, false)).toEqual([0]);
	});

	test("a short act is shown whole", () => {
		const parts = reelParts(2, true);
		expect(parts).toHaveLength(20);
		expect(parts[0]).toBe(0);
		expect(parts.at(-1)).toBeCloseTo(0.95);
	});

	test("a long one around its peak, never past its end", () => {
		for (const seconds of [4.6, 9, 40]) {
			const parts = reelParts(seconds, true);
			expect(parts).toHaveLength(45);
			expect(parts[0]).toBeGreaterThanOrEqual(0);
			expect(parts.at(-1)).toBeLessThan(1);
			expect(parts[stillFrame(45)]).toBeCloseTo(0.4, 1);
		}
	});
});
