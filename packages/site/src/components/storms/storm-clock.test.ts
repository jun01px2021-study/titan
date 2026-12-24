import { describe, expect, test } from "bun:test";
import type { Storm, StormsAnswer } from "@hype/contracts/overcharge-storm";

import {
	nextStormAsk,
	shownStorm,
	stormClock,
	stormTick,
	stormTimes,
} from "./storm-clock";

const NOW = Date.parse("2026-12-25T12:00:00.000Z");
const MINUTE = 60_000;
const at = (minutes: number) => new Date(NOW + minutes * MINUTE).toISOString();
const storm = (id: string, from: number, to: number): Storm => ({
	endsAt: at(to),
	id,
	kind: "overcharge",
	startsAt: at(from),
});
const answer = (
	upcoming: Storm[],
	active: Storm | null = null
): StormsAnswer => ({ active, now: at(0), upcoming });

describe("the Storm to show", () => {
	test("the running one comes before the next", () => {
		const shown = shownStorm(
			answer([storm("b", 90, 105)], storm("a", -5, 10)),
			NOW
		);
		expect(shown).toMatchObject({ running: true, storm: { id: "a" } });
	});

	test("an upcoming one runs once its start has passed", () => {
		const read = answer([storm("a", 5, 20)]);
		expect(shownStorm(read, NOW)?.running).toBe(false);
		expect(shownStorm(read, NOW + 5 * MINUTE)?.running).toBe(true);
	});

	test("one that ended gives way to the next, then to nothing", () => {
		const read = answer([storm("b", 90, 105)], storm("a", -5, 10));
		expect(shownStorm(read, NOW + 10 * MINUTE)?.storm.id).toBe("b");
		expect(shownStorm(read, NOW + 105 * MINUTE)).toBeNull();
	});
});

test("the countdown reads in seconds under an hour", () => {
	expect(stormClock(-5)).toBe("0:00");
	expect(stormClock(1)).toBe("0:01");
	expect(stormClock(9 * 60_000 + 4000)).toBe("9:04");
	expect(stormClock(60 * MINUTE)).toBe("1h 00m");
	expect(stormClock(185 * MINUTE)).toBe("3h 05m");
});

describe("times on the viewer's clock", () => {
	test("names today and tomorrow of that zone", () => {
		const evening = storm("a", 180, 195);
		expect(stormTimes(evening, NOW, "UTC")).toBe("Today, 15:00 to 15:15 UTC");
		// 20:00 in Singapore now, 23:00 when it starts.
		expect(stormTimes(evening, NOW, "Asia/Singapore")).toBe(
			"Today, 23:00 to 23:15 SGT"
		);
		expect(stormTimes(storm("b", 300, 315), NOW, "Asia/Singapore")).toBe(
			"Tomorrow, 01:00 to 01:15 SGT"
		);
	});
});

describe("when to draw again", () => {
	test("each second under an hour, slower before", () => {
		expect(stormTick(answer([storm("a", 5, 20)]), NOW + 250, false)).toBe(750);
		expect(stormTick(answer([storm("a", 300, 315)]), NOW, false)).toBe(30_000);
		expect(stormTick(answer([]), NOW, false)).toBeNull();
	});

	test("a banner sleeps until the start", () => {
		expect(stormTick(answer([storm("a", 90, 105)]), NOW, true)).toBe(
			90 * MINUTE
		);
		expect(stormTick(answer([], storm("a", -5, 10)), NOW, true)).toBe(1000);
	});
});

describe("when to ask again", () => {
	test("just after the next change", () => {
		const read = answer([storm("a", 2, 17)]);
		expect(nextStormAsk(read, NOW, 0)).toBe(2 * MINUTE + 500);
		expect(nextStormAsk(read, NOW, 1)).toBe(2 * MINUTE + 4500);
	});

	test("every five minutes from the last answer, whenever it is asked", () => {
		expect(nextStormAsk(answer([]), NOW, 0)).toBe(5 * MINUTE + 500);
		expect(nextStormAsk(answer([]), NOW + 4 * MINUTE, 0)).toBe(MINUTE + 500);
	});

	test("never in a tight loop", () => {
		expect(nextStormAsk(answer([]), NOW + 60 * MINUTE, 0)).toBe(2000);
	});
});
