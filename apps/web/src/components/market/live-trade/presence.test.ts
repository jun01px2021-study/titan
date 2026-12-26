import { describe, expect, test } from "bun:test";

import { BUSY_MS, presenceOf } from "./presence";

describe("what the other player reads about the viewer", () => {
	test("a page in the background is away, whatever came before", () => {
		expect(presenceOf(true, { at: 0, doing: "typing" }, 1)).toBe("away");
	});

	test("busy for a moment after the last key, then just here", () => {
		const busy = { at: 1000, doing: "typing" } as const;
		expect(presenceOf(false, busy, 1000 + BUSY_MS - 1)).toBe("typing");
		expect(presenceOf(false, busy, 1000 + BUSY_MS)).toBe("here");
		expect(presenceOf(false, null, 1000)).toBe("here");
	});
});
