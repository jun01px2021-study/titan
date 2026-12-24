// The roulette rules (#848): what every spot of the board pays on every
// pocket, the house edge, the wheel, the limits and the merge of bets.
import { describe, expect, test } from "bun:test";

import {
	mergeRouletteBets,
	ROULETTE_LIMITS,
	ROULETTE_POCKETS,
	ROULETTE_SPOTS,
	ROULETTE_TABLES,
	ROULETTE_WHEEL,
	type RouletteSpotKind,
	rouletteColour,
	rouletteLimitError,
	roulettePayout,
	rouletteSpot,
	rouletteTotal,
} from "./roulette-rules";

const POCKETS = Array.from({ length: ROULETTE_POCKETS }, (_, i) => i);

/** Kind: how many spots, how many numbers each covers, what it pays to 1. */
const KINDS: Record<RouletteSpotKind, [number, number, number]> = {
	column: [3, 12, 2],
	corner: [23, 4, 8],
	dozen: [3, 12, 2],
	even: [6, 18, 1],
	line: [11, 6, 5],
	split: [60, 2, 17],
	straight: [37, 1, 35],
	street: [14, 3, 11],
};

describe("the board", () => {
	for (const [kind, [count, covers, pays]] of Object.entries(KINDS)) {
		test(`${kind}: ${count} spots of ${covers} numbers pay ${pays} to 1`, () => {
			const spots = ROULETTE_SPOTS.filter((spot) => spot.kind === kind);
			expect(spots).toHaveLength(count);
			for (const spot of spots) {
				expect(new Set(spot.numbers).size).toBe(covers);
				expect(spot.pays).toBe(pays);
				for (const pocket of POCKETS) {
					expect(roulettePayout(spot.id, 10, pocket)).toBe(
						spot.numbers.includes(pocket) ? 10 * (pays + 1) : 0
					);
				}
			}
		});
	}

	test("every spot has its own id and its own numbers", () => {
		const total = Object.values(KINDS).reduce((sum, [n]) => sum + n, 0);
		expect(ROULETTE_SPOTS).toHaveLength(total);
		expect(new Set(ROULETTE_SPOTS.map((s) => s.id)).size).toBe(total);
		const numbers = ROULETTE_SPOTS.map((s) =>
			[...s.numbers].sort((a, b) => a - b).join()
		);
		expect(new Set(numbers).size).toBe(total);
	});

	test("the house keeps 1/37 of every bet, on every spot", () => {
		for (const spot of ROULETTE_SPOTS) {
			const back = POCKETS.reduce(
				(sum, pocket) => sum + roulettePayout(spot.id, 1, pocket),
				0
			);
			expect(back).toBe(ROULETTE_POCKETS - 1);
		}
	});

	test("known bets: zero beats the outside bets, a split pays 18 for 1", () => {
		for (const id of ["red", "black", "even", "odd", "low", "high"]) {
			expect(roulettePayout(id, 5, 0)).toBe(0);
		}
		expect(roulettePayout("dozen-1", 5, 0)).toBe(0);
		expect(roulettePayout("column-1", 5, 0)).toBe(0);
		expect(roulettePayout("split-17-20", 5, 20)).toBe(90);
		expect(roulettePayout("corner-0", 5, 0)).toBe(45);
		expect(roulettePayout("column-3", 5, 36)).toBe(15);
		expect(roulettePayout("no-such-spot", 5, 1)).toBe(0);
	});

	test("numbers that do not touch are no spot", () => {
		for (const id of ["split-3-4", "split-1-5", "corner-3", "line-34"]) {
			expect(rouletteSpot(id)).toBeUndefined();
		}
	});
});

describe("the wheel", () => {
	test("has one zero, each number once and red next to black", () => {
		expect([...ROULETTE_WHEEL].sort((a, b) => a - b)).toEqual(POCKETS);
		const colours = ROULETTE_WHEEL.map(rouletteColour);
		expect(colours.filter((c) => c === "green")).toHaveLength(1);
		expect(colours.filter((c) => c === "red")).toHaveLength(18);
		for (let i = 2; i < colours.length; i += 1) {
			expect(colours[i]).not.toBe(colours[i - 1]);
		}
	});
});

describe("limits", () => {
	for (const table of ROULETTE_TABLES) {
		test(`${table}: least and most on a spot, most in a round`, () => {
			const { max, min, round } = ROULETTE_LIMITS[table];
			const on = (coins: number) =>
				rouletteLimitError(table, [{ coins, spot: "red" }]);
			expect(on(min)).toBeNull();
			expect(on(max)).toBeNull();
			expect(on(min - 1)).toContain("smallest");
			expect(on(max + 1)).toContain("one spot");
			const full = Array.from({ length: round / max }, (_, i) => ({
				coins: max,
				spot: `straight-${i}`,
			}));
			expect(rouletteTotal(full)).toBe(round);
			expect(rouletteLimitError(table, full)).toBeNull();
			expect(
				rouletteLimitError(table, [...full, { coins: min, spot: "red" }])
			).toContain("one round");
		});
	}

	test("bets on one spot are added up before the limit is looked at", () => {
		const merged = mergeRouletteBets([
			{ coins: 30, spot: "red" },
			{ coins: 5, spot: "straight-7" },
			{ coins: 30, spot: "red" },
		]);
		expect(merged).toEqual([
			{ coins: 60, spot: "red" },
			{ coins: 5, spot: "straight-7" },
		]);
		expect(rouletteLimitError("scrap", merged)).toContain("one spot");
	});
});
