// Where a day's Overcharge Storms go (#1973). No database.
//
// Run: bun test src/services/storms/plan.test.ts
import { describe, expect, test } from "bun:test";

import {
	dayStartMs,
	hourWeights,
	keepsGap,
	MINUTE_MS,
	planDay,
	type Span,
	STORM_DAY_MS,
	stormHours,
	utcDay,
} from "./plan";

const DAY = "2026-12-25";
const START = dayStartMs(DAY);
/** Busy from 12:00 to 23:59 UTC. */
const HOURS = stormHours(
	Array.from({ length: 24 }, (_, hour) => (hour < 12 ? hour : 100 + hour))
);

/** The same numbers for every run (Park and Miller). */
function seeded(seed: number): () => number {
	let state = seed * 7919;
	return () => {
		state = (state * 48_271) % 2_147_483_647;
		return state / 2_147_483_647;
	};
}

const base = {
	count: 4,
	day: DAY,
	gapMinutes: 30,
	hours: HOURS,
	minutes: 15,
	notBefore: START,
	placed: [] as Span[],
};

const gapsHold = (spans: Span[], gapMinutes: number) =>
	spans.every((span, i) =>
		keepsGap(span, spans.toSpliced(i, 1), gapMinutes * MINUTE_MS)
	);

describe("planDay", () => {
	test("four Storms of 15 minutes, 30 minutes apart, three in quiet hours", () => {
		for (let seed = 1; seed <= 200; seed += 1) {
			const spans = planDay({ ...base, random: seeded(seed) });
			expect(spans).toHaveLength(4);
			expect(gapsHold(spans, 30)).toBe(true);
			for (const span of spans) {
				expect(span.end - span.start).toBe(15 * MINUTE_MS);
				expect(span.start).toBeGreaterThanOrEqual(START);
				expect(span.end).toBeLessThanOrEqual(START + STORM_DAY_MS);
			}
			const quiet = spans.filter(
				(span) => HOURS[new Date(span.start).getUTCHours()]?.quiet
			);
			expect(quiet.length).toBeGreaterThanOrEqual(3);
		}
	});

	test("keeps the gap from Storms that stay, also of the day before", () => {
		const placed = [
			{ end: START + 10 * MINUTE_MS, start: START - 5 * MINUTE_MS },
			{ end: START + 135 * MINUTE_MS, start: START + 120 * MINUTE_MS },
		];
		for (let seed = 1; seed <= 100; seed += 1) {
			const spans = planDay({ ...base, placed, random: seeded(seed) });
			expect(spans).toHaveLength(4);
			expect(gapsHold([...placed, ...spans], 30)).toBe(true);
		}
	});

	test("nothing starts before notBefore", () => {
		const notBefore = START + 20 * 60 * MINUTE_MS;
		const spans = planDay({ ...base, count: 1, notBefore, random: seeded(3) });
		expect(spans).toHaveLength(1);
		expect(spans[0]?.start).toBeGreaterThanOrEqual(notBefore);
	});

	test("the largest settings still keep the gap, and a full day gets fewer", () => {
		const spans = planDay({
			...base,
			count: 12,
			gapMinutes: 240,
			minutes: 60,
			random: seeded(5),
		});
		expect(spans.length).toBeGreaterThan(0);
		expect(spans.length).toBeLessThan(12);
		expect(gapsHold(spans, 240)).toBe(true);
		expect(planDay({ ...base, count: 0 })).toEqual([]);
	});
});

describe("hours", () => {
	test("the emptiest twelve are quiet and more likely", () => {
		expect(HOURS.filter((h) => h.quiet).map((h) => h.hour)).toEqual(
			Array.from({ length: 12 }, (_, hour) => hour)
		);
		const weights = hourWeights(HOURS);
		expect(weights[0]).toBe(6);
		expect(weights[23]).toBe(1);
	});

	test("with no counts yet every hour is the same", () => {
		const hours = stormHours([]);
		expect(hours.every((h) => h.quiet && h.players === 0)).toBe(true);
		expect(new Set(hourWeights(hours))).toEqual(new Set([1]));
	});

	test("days are UTC days", () => {
		expect(utcDay(START)).toBe(DAY);
		expect(utcDay(START - 1)).toBe("2026-12-24");
	});
});
