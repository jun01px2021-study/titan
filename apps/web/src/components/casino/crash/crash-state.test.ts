/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import {
	CLIMB_HEIGHT,
	CLIMB_WIDTH,
	climbPath,
	parseMultiplier,
	readBet,
} from "./crash-state";

describe("parseMultiplier", () => {
	test("reads whole and broken numbers", () => {
		expect(parseMultiplier("2")).toBe(200);
		expect(parseMultiplier("2.5")).toBe(250);
		expect(parseMultiplier(" 2,05x ")).toBe(205);
		expect(parseMultiplier("1.01")).toBe(101);
		expect(parseMultiplier("100")).toBe(10_000);
	});

	test("refuses what the server would refuse", () => {
		for (const text of ["", "1", "1.00", "100.01", "2.555", "-2", "2e1", "x"]) {
			expect(parseMultiplier(text)).toBeNull();
		}
	});
});

describe("readBet", () => {
	const form = {
		autoText: "",
		balance: 1000,
		coinsText: "10",
		table: "scrap" as const,
	};

	test("no automatic cash-out when its field is empty", () => {
		expect(readBet(form)).toEqual({ auto: null, coins: 10, error: null });
		expect(readBet({ ...form, autoText: "3.5" })).toEqual({
			auto: 350,
			coins: 10,
			error: null,
		});
	});

	test("a bet over the limit or the balance has a reason", () => {
		expect(readBet({ ...form, coinsText: "51" }).error).toContain("50");
		expect(readBet({ ...form, coinsText: "0" }).error).toContain("1");
		expect(readBet({ ...form, balance: 9 }).error).toContain("enough");
		// The balance is not known yet: the server decides.
		expect(readBet({ ...form, balance: null }).error).toBeNull();
	});

	test("text that is no number is refused", () => {
		expect(readBet({ ...form, coinsText: "" }).error).not.toBeNull();
		expect(readBet({ ...form, coinsText: "1.5" }).error).not.toBeNull();
		expect(readBet({ ...form, autoText: "fast" }).error).toContain("1.01x");
	});
});

describe("climbPath", () => {
	const ends = (path: string) =>
		(path.split("L").at(-1) ?? "").trim().split(" ").map(Number);

	test("starts at the bottom left and climbs", () => {
		expect(climbPath(0).startsWith(`M0.0 ${CLIMB_HEIGHT}.0`)).toBe(true);
		const [x = 0, y = 0] = ends(climbPath(4000));
		expect(x).toBe(CLIMB_WIDTH / 2);
		expect(y).toBeLessThan(CLIMB_HEIGHT);
		expect(y).toBeGreaterThan(0);
	});

	test("a long flight fills the drawing and stays in it", () => {
		expect(ends(climbPath(40_000))).toEqual([CLIMB_WIDTH, 0]);
	});
});
