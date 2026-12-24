import { describe, expect, test } from "bun:test";

import { MAP_WEEKS_AHEAD, mapWeeksToPick } from "./staff-map-week";

describe("mapWeeksToPick", () => {
	test("starts with this week's Monday and goes on by weeks", () => {
		const weeks = mapWeeksToPick(new Date("2026-12-24T12:00:00.000Z"));
		expect(weeks.slice(0, 3)).toEqual([
			"2026-12-21",
			"2026-12-28",
			"2027-01-04",
		]);
		expect(weeks).toHaveLength(MAP_WEEKS_AHEAD + 1);
	});

	test("changes on Monday 00:00 UTC, not before", () => {
		const first = (at: string) => mapWeeksToPick(new Date(at))[0];
		expect(first("2026-12-27T23:59:59.999Z")).toBe("2026-12-21");
		expect(first("2026-12-28T00:00:00.000Z")).toBe("2026-12-28");
	});
});
