/// <reference types="bun" />
// The hunt strip on the home and contracts pages: the count, who is awake,
// who wakes next and when. Every name here is made up.
import { describe, expect, test } from "bun:test";
import type { Legend, LegendsHunt } from "@hype/contracts/legends-hunt";

import { huntStripWords, huntTargetSlot, wakesIn } from "./legends-hunt-strip";

const NOW = Date.parse("2026-12-18T06:00:00.000Z");
const HOUR = 3_600_000;
const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII"] as const;

const legend = (slot: number, patch: Partial<Legend> = {}): Legend => ({
	art: null,
	beatenAt: null,
	className: "soldier",
	finalBlow: null,
	health: 1000,
	maxHealth: 1000,
	name: `Legend ${slot}`,
	numeral: NUMERALS[slot - 1] ?? "I",
	power: "Jumps on rockets.",
	slot,
	status: "asleep",
	team: "red",
	top: [],
	wakesAt: new Date(NOW + slot * 14 * HOUR).toISOString(),
	weapons: [],
	...patch,
});

const hunt = (legends: Legend[], allBeaten = false): LegendsHunt => ({
	allBeaten,
	endsAt: "2027-01-01T00:00:00.000Z",
	legends,
	open: true,
	season: 1,
});

const seven = (patch: (slot: number) => Partial<Legend> = () => ({})) =>
	[1, 2, 3, 4, 5, 6, 7].map((s) => legend(s, patch(s)));

const at = (ms: number) => new Date(NOW + ms).toISOString();

describe("wakesIn", () => {
	test("minutes, hours, then days", () => {
		expect(wakesIn(at(30 * 60_000), NOW)).toBe("in 30 min");
		expect(wakesIn(at(14 * HOUR), NOW)).toBe("in 14 h");
		expect(wakesIn(at(72 * HOUR), NOW)).toBe("in 3 days");
	});

	test("due, past or unreadable: any moment", () => {
		expect(wakesIn(at(-5000), NOW)).toBe("any moment");
		expect(wakesIn("not a date", NOW)).toBe("any moment");
	});
});

describe("huntStripWords", () => {
	test("before the first wake: the first legend and when", () => {
		expect(huntStripWords(hunt(seven()), NOW)).toEqual({
			go: "See the hunt",
			kicker: "Legend hunt · 0 of 7 beaten",
			name: "Legend 1 wakes in 14 h",
		});
	});

	// NOW is turn II of an odd UTC day, run VII to I: slot 6 has the turn.
	test("the turn's legend is the target while it is awake", () => {
		const all = hunt(seven(() => ({ status: "awake" })));
		expect(huntStripWords(all, NOW)).toEqual({
			go: "Join the fight",
			kicker: "Legend hunt · 0 of 7 beaten",
			name: "Legend 6 is the target",
		});
		expect(huntTargetSlot(all, NOW)).toBe(6);
	});

	test("its legend asleep: the longest awake is the target", () => {
		const status = (s: number): Partial<Legend> => {
			if (s === 1) {
				return { status: "beaten" };
			}
			return s === 2 ? { status: "awake" } : {};
		};
		expect(huntStripWords(hunt(seven(status)), NOW)).toEqual({
			go: "Join the fight",
			kicker: "Legend hunt · 1 of 7 beaten",
			name: "Legend 2 is the target",
		});
	});

	test("two awake at once: the lowest slot is the target", () => {
		const words = huntStripWords(
			hunt(seven((s) => (s < 3 ? { status: "awake" } : {}))),
			NOW
		);
		expect(words.name).toBe("Legend 1 is the target");
	});

	test("a beaten legend has no turn: the next one standing is the target (#1614)", () => {
		// 25 Dec runs I to VII: with III beaten, IV has 08:00 to 12:00 UTC.
		const at4 = Date.parse("2026-12-25T09:50:00.000Z");
		const legends = seven((s) =>
			s === 3
				? { beatenAt: "2026-12-22T20:54:58.000Z", status: "beaten" }
				: { status: "awake" }
		);
		expect(huntTargetSlot(hunt(legends), at4)).toBe(4);
		expect(huntStripWords(hunt(legends), at4).name).toBe(
			"Legend 4 is the target"
		);
	});

	test("the next to wake is the earliest, not the lowest slot", () => {
		const words = huntStripWords(
			hunt(seven((s) => (s === 5 ? { wakesAt: at(HOUR) } : {}))),
			NOW
		);
		expect(words.name).toBe("Legend 5 wakes in 1 h");
	});

	test("all beaten", () => {
		const words = huntStripWords(
			hunt(
				seven(() => ({ status: "beaten" })),
				true
			),
			NOW
		);
		expect(words.name).toBe("All seven legends beaten");
	});

	test("none left to fight but some got away: the count", () => {
		const words = huntStripWords(
			hunt(seven((s) => ({ status: s < 4 ? "beaten" : "escaped" }))),
			NOW
		);
		expect(words.name).toBe("3 of 7 beaten");
	});
});
