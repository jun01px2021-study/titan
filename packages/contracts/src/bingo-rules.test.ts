// The rules of bingo (#220): what a card costs, how the pot is split and who
// is first. The house can only ever add its fixed part.
import { describe, expect, test } from "bun:test";

import {
	BINGO_BALL_MS,
	BINGO_EVERY_MS,
	BINGO_FREE_CELL,
	BINGO_HOUSE_COINS,
	BINGO_LINES,
	BINGO_MIN_SALE_MS,
	BINGO_NUMBERS,
	bingoBallsOut,
	bingoCost,
	bingoLetter,
	bingoLineCells,
	bingoMarks,
	bingoMissing,
	bingoPot,
	bingoResult,
	bingoShares,
	nextBingoStart,
} from "./bingo-rules";

/** A card whose columns start `shift` numbers into their range (0, 5 or 10). */
const cardAt = (shift: number): number[] =>
	Array.from({ length: 25 }, (_, cell) =>
		cell === BINGO_FREE_CELL
			? 0
			: (cell % 5) * 15 + Math.floor(cell / 5) + 1 + shift
	);

/** `first`, then every other number from low to high. */
const orderFrom = (first: number[]): number[] => [
	...first,
	...Array.from({ length: BINGO_NUMBERS }, (_, i) => i + 1).filter(
		(number) => !first.includes(number)
	),
];

const numbersOf = (cells: number[]) => cells.filter((number) => number > 0);

describe("numbers and lines", () => {
	test("each letter has fifteen numbers", () => {
		expect([1, 15, 16, 31, 60, 61, 75].map(bingoLetter)).toEqual([
			"B",
			"B",
			"I",
			"N",
			"G",
			"O",
			"O",
		]);
	});

	test("five rows, five columns and two diagonals", () => {
		expect(BINGO_LINES).toHaveLength(12);
		expect(new Set(BINGO_LINES.map((line) => line.join())).size).toBe(12);
		const middle = BINGO_LINES.filter((line) => line.includes(BINGO_FREE_CELL));
		expect(middle).toHaveLength(4);
	});
});

describe("the clock", () => {
	test("draws start on the half hour, with time left to buy", () => {
		const at = (time: string) =>
			nextBingoStart(new Date(`2026-12-25T${time}Z`)).toISOString();
		expect(at("10:00:00")).toBe("2026-12-25T10:30:00.000Z");
		expect(at("10:28:00")).toBe("2026-12-25T10:30:00.000Z");
		expect(at("10:28:01")).toBe("2026-12-25T11:00:00.000Z");
		expect(at("23:59:00")).toBe("2026-12-26T00:30:00.000Z");
		expect(BINGO_MIN_SALE_MS).toBeLessThan(BINGO_EVERY_MS);
	});

	test("a number every four seconds, 75 at most", () => {
		const start = new Date("2026-12-25T10:30:00Z");
		const after = (ms: number) =>
			bingoBallsOut(start, new Date(start.getTime() + ms));
		expect(after(-1)).toBe(0);
		expect(after(0)).toBe(1);
		expect(after(BINGO_BALL_MS - 1)).toBe(1);
		expect(after(BINGO_BALL_MS)).toBe(2);
		expect(after(BINGO_EVERY_MS)).toBe(BINGO_NUMBERS);
	});

	test("the longest draw ends before the next one starts", () => {
		expect(BINGO_NUMBERS * BINGO_BALL_MS + BINGO_MIN_SALE_MS).toBeLessThan(
			BINGO_EVERY_MS
		);
	});
});

describe("coins", () => {
	test("the first card is free, whatever the order of buying", () => {
		expect(bingoCost(0, 1)).toBe(0);
		expect(bingoCost(0, 5)).toBe(20);
		expect(bingoCost(1, 4)).toBe(20);
		expect(bingoCost(0, 2) + bingoCost(2, 3)).toBe(20);
	});

	test("the house adds the same for three players or five hundred", () => {
		expect(bingoPot(0, 2)).toEqual({ full: 0, house: 0, line: 0, total: 0 });
		expect(bingoPot(0, 3).total).toBe(BINGO_HOUSE_COINS);
		expect(bingoPot(10_000, 500).total).toBe(10_000 + BINGO_HOUSE_COINS);
	});

	test("the two prizes are the whole pot, no coin more or less", () => {
		for (let coins = 0; coins <= 200; coins += 5) {
			for (const players of [1, 3]) {
				const pot = bingoPot(coins, players);
				expect(pot.line + pot.full).toBe(coins + pot.house);
				expect(pot.line).toBe(Math.floor(pot.total / 4));
			}
		}
	});

	test("shares add up, odd coins go to the first ones", () => {
		expect(bingoShares(10, 3)).toEqual([4, 3, 3]);
		expect(bingoShares(2, 3)).toEqual([1, 1, 0]);
		expect(bingoShares(0, 2)).toEqual([0, 0]);
	});
});

describe("who is first", () => {
	const low = cardAt(0);
	const high = cardAt(5);

	test("a line takes five numbers, a full card twenty-four", () => {
		// Row by row: the first row is a line.
		const order = orderFrom(numbersOf(low));
		expect(bingoResult([[high], [low]], order)).toEqual({
			fullBall: 24,
			fullWinners: [1],
			lineBall: 5,
			lineWinners: [1],
		});
	});

	test("a line through the free middle takes four", () => {
		const middleRow = low.slice(10, 15).filter((number) => number > 0);
		const result = bingoResult([[low]], orderFrom(middleRow));
		expect(result?.lineBall).toBe(4);
	});

	test("players on the same number share, a player's own cards count once", () => {
		const order = orderFrom(numbersOf(low));
		const result = bingoResult([[low, low], [high], [low]], order);
		expect(result?.lineWinners).toEqual([0, 2]);
		expect(result?.fullWinners).toEqual([0, 2]);
	});

	test("nobody has a card: nobody wins", () => {
		expect(bingoResult([], orderFrom([]))).toBeNull();
		expect(bingoResult([[]], orderFrom([]))).toBeNull();
	});
});

describe("a card on the page", () => {
	test("marks itself and counts what is missing", () => {
		const card = cardAt(0);
		const none = bingoMarks(card, new Set());
		expect(none.filter(Boolean)).toHaveLength(1);
		expect(bingoMissing(none)).toEqual({ full: 24, line: 4 });
		const row = bingoMarks(card, new Set(card.slice(0, 5)));
		expect([...bingoLineCells(row)]).toEqual([0, 1, 2, 3, 4]);
		expect(bingoMissing(row)).toEqual({ full: 19, line: 0 });
		const all = bingoMarks(card, new Set(card));
		expect(bingoMissing(all)).toEqual({ full: 0, line: 0 });
	});
});
