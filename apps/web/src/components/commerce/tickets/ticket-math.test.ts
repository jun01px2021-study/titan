import { describe, expect, test } from "bun:test";

import { activeUntil, endAfterRedeem, ticketProgress } from "./ticket-math";

const NOW = Date.parse("2026-12-24T12:00:00.000Z");

describe("ticketProgress", () => {
	test("an empty balance needs the full price", () => {
		expect(ticketProgress(0, 10)).toEqual({
			missing: 10,
			percent: 0,
			redemptions: 0,
		});
	});

	test("some tickets fill part of the bar", () => {
		expect(ticketProgress(3, 10)).toEqual({
			missing: 7,
			percent: 30,
			redemptions: 0,
		});
	});

	test("the bar is full from the first redemption on", () => {
		expect(ticketProgress(10, 10)).toEqual({
			missing: 10,
			percent: 100,
			redemptions: 1,
		});
		expect(ticketProgress(23, 10)).toEqual({
			missing: 7,
			percent: 100,
			redemptions: 2,
		});
	});
});

describe("the Titan+ end date", () => {
	test("Titan+ that ran out is not on", () => {
		expect(activeUntil(null, NOW)).toBeNull();
		expect(activeUntil("2026-12-20T00:00:00.000Z", NOW)).toBeNull();
		expect(activeUntil("2026-12-31T00:00:00.000Z", NOW)).toBe(
			"2026-12-31T00:00:00.000Z"
		);
	});

	test("a redemption starts now without Titan+, and adds to what is left", () => {
		expect(endAfterRedeem(null, 7, NOW)).toBe("2026-12-31T12:00:00.000Z");
		expect(endAfterRedeem("2026-12-20T00:00:00.000Z", 7, NOW)).toBe(
			"2026-12-31T12:00:00.000Z"
		);
		expect(endAfterRedeem("2026-12-31T00:00:00.000Z", 7, NOW)).toBe(
			"2027-01-07T00:00:00.000Z"
		);
	});
});
