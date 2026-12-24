import { describe, expect, test } from "bun:test";

import {
	AUTO_EXCHANGE_MAX_GEMS,
	gemsAboveKeep,
	nextScheduledExchange,
	ruleWords,
} from "./auto-exchange";
import { autoExchangeRequestSchema } from "./auto-exchange-schemas";

const at = (iso: string) => new Date(iso);

describe("nextScheduledExchange", () => {
	test("daily: later today, or tomorrow once the hour has come", () => {
		const rule = { hour: 15, kind: "daily" } as const;
		expect(nextScheduledExchange(rule, at("2026-12-25T14:59:59.999Z"))).toEqual(
			at("2026-12-25T15:00:00Z")
		);
		expect(nextScheduledExchange(rule, at("2026-12-25T15:00:00Z"))).toEqual(
			at("2026-12-26T15:00:00Z")
		);
	});

	test("weekly: the next such weekday, a week on once it has passed", () => {
		// 25 Dec 2026 is a Friday.
		const friday = { hour: 0, kind: "weekly", weekday: 5 } as const;
		expect(nextScheduledExchange(friday, at("2026-12-25T00:00:01Z"))).toEqual(
			at("2027-01-01T00:00:00Z")
		);
		const thursday = { hour: 23, kind: "weekly", weekday: 4 } as const;
		expect(nextScheduledExchange(thursday, at("2026-12-25T12:00:00Z"))).toEqual(
			at("2026-12-31T23:00:00Z")
		);
	});
});

test("gemsAboveKeep never goes below zero or above one conversion", () => {
	expect(gemsAboveKeep(640, 100)).toBe(540);
	expect(gemsAboveKeep(50, 100)).toBe(0);
	expect(gemsAboveKeep(5_000_000, 0)).toBe(AUTO_EXCHANGE_MAX_GEMS);
});

test("a rule in words", () => {
	expect(ruleWords({ hour: 9, kind: "daily" })).toBe("Every day at 09:00 UTC");
	expect(ruleWords({ hour: 15, kind: "weekly", weekday: 0 })).toBe(
		"Every Sunday at 15:00 UTC"
	);
	expect(ruleWords({ kind: "threshold", threshold: 1500 })).toBe(
		"When you have 1,500 gems or more"
	);
});

describe("autoExchangeRequestSchema", () => {
	const on = (rule: unknown, keep = 0) => ({
		keep,
		on: true,
		rateCents: 30,
		rule,
	});
	const accepts = (body: unknown) =>
		autoExchangeRequestSchema.safeParse(body).success;

	test("takes a schedule, a threshold, or off", () => {
		expect(accepts(on({ hour: 0, kind: "daily" }))).toBe(true);
		expect(accepts(on({ hour: 23, kind: "weekly", weekday: 6 }))).toBe(true);
		expect(accepts(on({ kind: "threshold", threshold: 500 }, 499))).toBe(true);
		expect(accepts({ on: false })).toBe(true);
	});

	test("refuses a threshold that is not above what is kept, and odd times", () => {
		expect(accepts(on({ kind: "threshold", threshold: 500 }, 500))).toBe(false);
		expect(accepts(on({ kind: "threshold", threshold: 9 }))).toBe(false);
		expect(accepts(on({ hour: 24, kind: "daily" }))).toBe(false);
		expect(accepts(on({ hour: 1, kind: "daily" }, -1))).toBe(false);
	});

	test("turning on without the rate the player saw is refused", () => {
		expect(
			accepts({ keep: 0, on: true, rule: { hour: 1, kind: "daily" } })
		).toBe(false);
	});
});
