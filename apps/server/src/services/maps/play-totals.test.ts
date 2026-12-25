// Since when all-time play counts: the first servers' days and today's samples.
import { describe, expect, test } from "bun:test";
import { recordedSpans } from "./play-totals";

const old = [
	{ from: "2022-03-01", seconds: 10, to: "2025-03-15" },
	{ from: "2021-09-05", seconds: 20, to: "2024-01-01" },
];

describe("recordedSpans", () => {
	test("a break between the old servers and today's is kept", () => {
		expect(recordedSpans(old, "2026-12-13")).toEqual([
			{ from: "2021-09-05", to: "2025-03-15" },
			{ from: "2026-12-13", to: null },
		]);
	});

	test("one stretch when the samples start the day after, or before", () => {
		const one = [{ from: "2021-09-05", to: null }];
		expect(recordedSpans(old, "2025-03-16")).toEqual(one);
		expect(recordedSpans(old, "2025-01-01")).toEqual(one);
	});

	test("only one source, or none", () => {
		expect(recordedSpans([], "2026-12-13")).toEqual([
			{ from: "2026-12-13", to: null },
		]);
		expect(recordedSpans(old, null)).toEqual([
			{ from: "2021-09-05", to: "2025-03-15" },
		]);
		expect(recordedSpans([], null)).toEqual([]);
	});
});
