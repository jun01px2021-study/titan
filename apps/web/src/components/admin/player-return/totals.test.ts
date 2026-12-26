/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type {
	PlayerReturnCounts,
	PlayerReturnDay,
} from "@hype/contracts/player-return";

import { dayShare, percentOf, periodTotals, secondsText } from "./totals";

const none: PlayerReturnCounts = {
	back1: 0,
	back3: 0,
	back7: 0,
	connected: 0,
	gotIn: 0,
	played10: 0,
};
const noLoading = { left: 0, medianSeconds: null, recorded: 0 };

const day = (
	counts: Partial<PlayerReturnCounts>,
	patch: Partial<PlayerReturnDay> = {}
): PlayerReturnDay => ({
	complete: { back1: true, back3: true, back7: true },
	day: "2026-12-13",
	loading: { new: noLoading, returning: noLoading },
	players: { new: { ...none, ...counts }, returning: none },
	...patch,
});

describe("percentOf", () => {
	test("a small group has no percent", () => {
		expect(percentOf({ open: false, part: 3, whole: 8 })).toBeNull();
		expect(percentOf({ open: false, part: 0, whole: 0 })).toBeNull();
		expect(percentOf({ open: false, part: 19, whole: 19 })).toBeNull();
	});

	test("rounds from 20 players on", () => {
		expect(percentOf({ open: false, part: 5, whole: 20 })).toBe("25%");
		expect(percentOf({ open: false, part: 1, whole: 3000 })).toBe("0%");
	});

	test("the first step is measured against nothing", () => {
		expect(percentOf({ open: false, part: 50, whole: null })).toBeNull();
	});
});

describe("dayShare", () => {
	const counts = { back3: 6, connected: 40, gotIn: 25, played10: 18 };

	test("got in and played are of the connected, back of those who got in", () => {
		const one = day(counts);
		expect(dayShare(one, "new", "gotIn")).toEqual({
			open: false,
			part: 25,
			whole: 40,
		});
		expect(dayShare(one, "new", "played10").whole).toBe(40);
		expect(dayShare(one, "new", "back3")).toEqual({
			open: false,
			part: 6,
			whole: 25,
		});
	});

	test("a window that is not over is open", () => {
		const one = day(counts, {
			complete: { back1: true, back3: false, back7: false },
		});
		expect(dayShare(one, "new", "back1").open).toBe(false);
		expect(dayShare(one, "new", "back3").open).toBe(true);
	});
});

describe("periodTotals", () => {
	test("back within 7 days leaves out the days that are not over", () => {
		const totals = periodTotals(
			[
				day({ back1: 5, back7: 10, connected: 40, gotIn: 25 }),
				day(
					{ back1: 4, back7: 4, connected: 30, gotIn: 20 },
					{ complete: { back1: true, back3: false, back7: false } }
				),
			],
			"new"
		);
		const of = (step: string) => totals.find((total) => total.step === step);
		expect(of("connected")).toMatchObject({ days: 2, part: 70, whole: null });
		expect(of("back1")).toMatchObject({ days: 2, part: 9, whole: 45 });
		expect(of("back7")).toMatchObject({ days: 1, part: 10, whole: 25 });
	});

	test("no days give zeros", () => {
		expect(periodTotals([], "returning")[5]).toEqual({
			days: 0,
			open: false,
			part: 0,
			step: "back7",
			whole: 0,
		});
	});
});

test("secondsText", () => {
	expect(secondsText(45)).toBe("45 s");
	expect(secondsText(120)).toBe("2 min");
	expect(secondsText(249)).toBe("4 min 9 s");
});
