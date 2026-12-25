/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { DAY_MS, HOUR_MS, MINUTE_MS } from "@hype/contracts/auction-rules";

import {
	clockText,
	startsInWords,
	timeLeftText,
	timeLeftWords,
} from "./auction-clock";

describe("auction clock", () => {
	test("big clock", () => {
		expect(clockText(2 * DAY_MS + 4 * HOUR_MS)).toBe("2d 04h");
		expect(clockText(4 * HOUR_MS + 12 * MINUTE_MS + 33_000)).toBe("4:12:33");
		expect(clockText(12 * MINUTE_MS + 5000)).toBe("12:05");
		expect(clockText(400)).toBe("0:01");
		expect(clockText(0)).toBe("0:00");
		expect(clockText(-900)).toBe("0:00");
	});

	test("short text for cards", () => {
		expect(timeLeftText(2 * DAY_MS + 4 * HOUR_MS + 5000)).toBe("2d 4h");
		expect(timeLeftText(3 * DAY_MS)).toBe("3d");
		expect(timeLeftText(4 * HOUR_MS + 12 * MINUTE_MS)).toBe("4h 12m");
		expect(timeLeftText(12 * MINUTE_MS + 5000)).toBe("12m 05s");
		expect(timeLeftText(42_000)).toBe("42s");
		expect(timeLeftText(0)).toBe("Ended");
	});

	test("words for screen readers", () => {
		expect(timeLeftWords(DAY_MS + HOUR_MS)).toBe("1 day 1 hour left");
		expect(timeLeftWords(2 * HOUR_MS)).toBe("2 hours left");
		expect(timeLeftWords(3 * MINUTE_MS + 4000)).toBe("3 minutes left");
		expect(timeLeftWords(1000)).toBe("1 second left");
		expect(timeLeftWords(0)).toBe("Ended");
		expect(startsInWords(2 * HOUR_MS + 5 * MINUTE_MS)).toBe(
			"Starts in 2 hours 5 minutes"
		);
		expect(startsInWords(0)).toBe("Starts in 1 second");
	});
});
