import { describe, expect, test } from "bun:test";

import { fullSplit, minutesLeft, startMinutes, wholeIn } from "./hire-model";

describe("hire model", () => {
	test("the full split takes the fee out of what the target earns", () => {
		expect(
			fullSplit({ feePercent: 10, minutes: 30, pricePerMinute: 20 })
		).toEqual({
			feeGems: 60,
			grossGems: 600,
			paidGems: 540,
			refundedGems: 0,
			workedMinutes: 30,
		});
	});

	test("a started minute still counts as left", () => {
		expect(minutesLeft({ minutes: 10, workedSeconds: 61 })).toBe(9);
		expect(minutesLeft({ minutes: 10, workedSeconds: 600 })).toBe(0);
	});

	test("only whole numbers inside the range are taken", () => {
		expect(wholeIn("5", 5, 240)).toBe(5);
		expect(wholeIn("", 0, 240)).toBeNull();
		expect(wholeIn("5.5", 5, 240)).toBeNull();
		expect(wholeIn("241", 5, 240)).toBeNull();
	});

	test("a deal starts at half an hour when the offer allows it", () => {
		expect(startMinutes({ maxMinutes: 240, minMinutes: 5 })).toBe(30);
		expect(startMinutes({ maxMinutes: 20, minMinutes: 5 })).toBe(20);
		expect(startMinutes({ maxMinutes: 240, minMinutes: 60 })).toBe(60);
	});
});
