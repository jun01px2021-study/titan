import { describe, expect, test } from "bun:test";
import { PLUS_GIFT_DAYS } from "@hype/contracts/staff-people";

import { GIFT_CHOICES, giftEnd, giftOf, untilProblem } from "./plus-gift";

const NOW = Date.parse("2026-12-23T12:00:00.000Z");
const LATER = "2027-01-10T12:00:00.000Z";

describe("Titan+ from staff: the dialog's choices (#1702)", () => {
	test("every length the server takes can be chosen", () => {
		const days = GIFT_CHOICES.flatMap(({ value }) => {
			const gift = giftOf(value, LATER);
			return gift?.kind === "days" ? [gift.days] : [];
		});
		expect(days).toEqual([...PLUS_GIFT_DAYS]);
		expect(giftOf("lifetime", null)).toEqual({ kind: "lifetime" });
		expect(giftOf("until", LATER)).toEqual({ kind: "until", until: LATER });
		expect(giftOf("until", null)).toBeNull();
	});

	test("days go on top of the time that is left", () => {
		const week = { days: 7, kind: "days" } as const;
		expect(giftEnd(week, null, NOW)).toEqual(
			new Date("2026-12-30T12:00:00.000Z")
		);
		expect(giftEnd(week, "2026-12-01T00:00:00.000Z", NOW)).toEqual(
			new Date("2026-12-30T12:00:00.000Z")
		);
		expect(giftEnd(week, LATER, NOW)).toEqual(
			new Date("2027-01-17T12:00:00.000Z")
		);
		expect(giftEnd({ kind: "lifetime" }, LATER, NOW)).toBe("never");
	});

	test("a date must be complete, ahead, and after the current end", () => {
		expect(untilProblem(null, null, NOW)).toBeString();
		expect(untilProblem("2026-12-22T12:00:00.000Z", null, NOW)).toBeString();
		expect(untilProblem("2027-01-09T12:00:00.000Z", LATER, NOW)).toBeString();
		expect(untilProblem("2027-01-11T12:00:00.000Z", LATER, NOW)).toBeNull();
		expect(untilProblem(LATER, null, NOW)).toBeNull();
	});
});
