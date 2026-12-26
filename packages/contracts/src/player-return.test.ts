import { describe, expect, test } from "bun:test";

import { dayAfter, playerReturnQuerySchema, windowOver } from "./player-return";

test("dayAfter crosses months and years", () => {
	expect(dayAfter("2026-12-30", 3)).toBe("2027-01-02");
	expect(dayAfter("2026-12-13", 0)).toBe("2026-12-13");
});

describe("windowOver", () => {
	test("a window is over once its last day has ended", () => {
		const at = (iso: string) => new Date(iso);
		expect(windowOver("2026-12-13", 1, at("2026-12-14T23:59:59Z"))).toBe(false);
		expect(windowOver("2026-12-13", 1, at("2026-12-15T00:00:00Z"))).toBe(true);
		expect(windowOver("2026-12-13", 3, at("2026-12-16T12:00:00Z"))).toBe(false);
		expect(windowOver("2026-12-13", 3, at("2026-12-17T00:00:00Z"))).toBe(true);
		expect(windowOver("2026-12-13", 7, at("2026-12-21T00:20:00Z"))).toBe(true);
	});
});

describe("the query", () => {
	test("defaults to 30 days without a filter", () => {
		expect(playerReturnQuerySchema.parse({})).toEqual({ days: 30 });
	});

	test("refuses other periods and ids", () => {
		for (const query of [
			{ days: "7" },
			{ server: "hk1" },
			{ launcher: "maybe" },
			{ map: "" },
		]) {
			expect(playerReturnQuerySchema.safeParse(query).success).toBe(false);
		}
	});
});
