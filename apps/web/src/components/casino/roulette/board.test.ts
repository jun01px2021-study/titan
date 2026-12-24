/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import {
	ROULETTE_LIMITS,
	ROULETTE_SPOTS,
	ROULETTE_TABLES,
	ROULETTE_WHEEL,
	rouletteSpot,
} from "@hype/contracts/roulette-rules";

import {
	BOARD_BETWEEN,
	BOARD_COLUMNS,
	BOARD_FIELDS,
	BOARD_ROWS,
	type BoardPlace,
	chipText,
	placeAfterKey,
	pocketAngle,
	ROULETTE_CHIPS,
	slipError,
	spotLabel,
	wheelTurn,
} from "./board";

const placeOf = (places: readonly BoardPlace[], id: string): BoardPlace => {
	const place = places.find((p) => p.id === id);
	if (!place) {
		throw new Error(`no place for ${id}`);
	}
	return place;
};

describe("the roulette board", () => {
	test("every spot is on it exactly once", () => {
		const ids = [...BOARD_FIELDS, ...BOARD_BETWEEN].map((p) => p.id);
		expect(ids.toSorted()).toEqual(ROULETTE_SPOTS.map((s) => s.id).toSorted());
	});

	test("the fields stay on the board and do not overlap", () => {
		const taken = new Set<string>();
		for (const { h, id, w, x, y } of BOARD_FIELDS) {
			for (let column = x - w / 2; column < x + w / 2; column += 1) {
				for (let row = y - h / 2; row < y + h / 2; row += 1) {
					expect(column).toBeGreaterThanOrEqual(0);
					expect(column).toBeLessThan(BOARD_COLUMNS);
					expect(row).toBeGreaterThanOrEqual(0);
					expect(row).toBeLessThan(BOARD_ROWS);
					const cell = `${column}:${row}`;
					expect({ cell, id, taken: taken.has(cell) }).toEqual({
						cell,
						id,
						taken: false,
					});
					taken.add(cell);
				}
			}
		}
	});

	test("a bet between numbers touches every number it covers", () => {
		for (const { id, x, y } of BOARD_BETWEEN) {
			const spot = rouletteSpot(id);
			// Streets and six lines sit at the edge of the rows they cover.
			const wide = spot?.kind === "street" || spot?.kind === "line";
			for (const n of spot?.numbers ?? []) {
				const field = placeOf(BOARD_FIELDS, `straight-${n}`);
				const reach = wide || id === "corner-0" ? 3 : field.w / 2;
				expect({ id, n, near: Math.abs(field.x - x) <= reach }).toEqual({
					id,
					n,
					near: true,
				});
				expect({ id, n, near: Math.abs(field.y - y) <= 0.5 }).toEqual({
					id,
					n,
					near: true,
				});
			}
		}
	});

	test("two bets between numbers never sit on the same place", () => {
		const centres = BOARD_BETWEEN.map((p) => `${p.x}:${p.y}`);
		expect(new Set(centres).size).toBe(centres.length);
	});
});

describe("the arrow keys", () => {
	const go = (from: string, key: string) =>
		placeAfterKey(BOARD_FIELDS, from, key);

	test("go to the next number in that direction", () => {
		expect(go("straight-5", "ArrowRight")).toBe("straight-6");
		expect(go("straight-5", "ArrowLeft")).toBe("straight-4");
		expect(go("straight-5", "ArrowUp")).toBe("straight-2");
		expect(go("straight-5", "ArrowDown")).toBe("straight-8");
	});

	test("reach the zero, the columns, the dozens and the evens", () => {
		expect(go("straight-3", "ArrowUp")).toBe("straight-0");
		expect(go("straight-34", "ArrowDown")).toBe("column-1");
		expect(go("straight-6", "ArrowRight")).toBe("dozen-1");
		expect(go("dozen-1", "ArrowDown")).toBe("dozen-2");
		expect(go("dozen-1", "ArrowRight")).toBe("low");
		expect(go("low", "ArrowDown")).toBe("even");
	});

	test("stop at the edge and ignore other keys", () => {
		expect(go("straight-4", "ArrowLeft")).toBeNull();
		expect(go("straight-4", "Tab")).toBeNull();
		expect(go("nothing", "ArrowLeft")).toBeNull();
	});

	test("stop between two numbers when those bets are shown", () => {
		const all = [...BOARD_FIELDS, ...BOARD_BETWEEN];
		expect(placeAfterKey(all, "straight-5", "ArrowRight")).toBe("split-5-6");
		expect(placeAfterKey(all, "split-5-6", "ArrowDown")).toBe("corner-5");
		expect(placeAfterKey(all, "straight-4", "ArrowLeft")).toBe("street-4");
	});
});

describe("the wheel", () => {
	test("stops with the pocket at the top after the laps asked for", () => {
		let from = 0;
		for (const pocket of ROULETTE_WHEEL) {
			const turn = wheelTurn(from, pocket, 2);
			expect(turn).toBeGreaterThanOrEqual(from + 720);
			expect(turn).toBeLessThan(from + 1080.001);
			const off = (((turn + pocketAngle(pocket)) % 360) + 360) % 360;
			expect(Math.min(off, 360 - off)).toBeCloseTo(0, 6);
			from = turn;
		}
	});
});

describe("the chips and the slip", () => {
	test("every chip is a legal bet at its table", () => {
		for (const table of ROULETTE_TABLES) {
			for (const chip of ROULETTE_CHIPS[table]) {
				expect(chip).toBeGreaterThanOrEqual(ROULETTE_LIMITS[table].min);
				expect(chip).toBeLessThanOrEqual(ROULETTE_LIMITS[table].max);
			}
		}
	});

	test("chips stay short", () => {
		expect([50, 500, 1000, 2500, 5000].map(chipText)).toEqual([
			"50",
			"500",
			"1K",
			"2.5K",
			"5K",
		]);
	});

	test("bets already placed count towards the limit, not the balance", () => {
		const table = "scrap" as const;
		const red = (coins: number) => [{ coins, spot: "red" }];
		expect(
			slipError({ add: red(10), balance: 10, placed: red(40), slip: [], table })
		).toBeNull();
		expect(
			slipError({ add: red(11), balance: 99, placed: red(40), slip: [], table })
		).toBe("The most you can put on one spot here is 50.");
		expect(
			slipError({ add: red(5), balance: 9, placed: [], slip: red(5), table })
		).toBe("You do not have enough lucky coins for that.");
		expect(
			slipError({ add: red(5), balance: null, placed: [], slip: [], table })
		).toBeNull();
	});

	test("a spot says what it is, what it pays and what is on it", () => {
		expect(spotLabel("straight-17", 50, 0)).toBe(
			"Number 17, black, pays 35 to 1, 50 coins on it"
		);
		expect(spotLabel("split-17-20", 0, 10)).toBe(
			"Split 17 and 20, pays 17 to 1, 10 coins not placed yet"
		);
	});
});
