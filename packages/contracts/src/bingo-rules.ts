// The rules of bingo (#220): the numbers, the card, the lines and the pot. No
// imports: the server deals and pays with them, client components show them.

/** A card has a column for each letter, with numbers of its own range. */
export const BINGO_LETTERS = ["B", "I", "N", "G", "O"] as const;
export type BingoLetter = (typeof BINGO_LETTERS)[number];

export const BINGO_SIZE = BINGO_LETTERS.length;
/** Numbers a column takes its five from: B 1 to 15, I 16 to 30 and so on. */
export const BINGO_COLUMN_RANGE = 15;
export const BINGO_NUMBERS = BINGO_SIZE * BINGO_COLUMN_RANGE;
/** The cell in the middle: 0 on the card, marked from the start. */
export const BINGO_FREE_CELL = 12;

/** One card is free in every draw, the others cost Lucky Coins. */
export const BINGO_FREE_CARDS = 1;
export const BINGO_MAX_CARDS = 5;
export const BINGO_CARD_COINS = 5;
/** Players that fit in one draw. */
export const BINGO_MAX_PLAYERS = 500;

/**
 * What the house adds to a pot. It is the same however many play and it needs
 * three players, so all draws of a day together never make more than
 * 48 x 30 = 1440 new Lucky Coins, for everybody together.
 */
export const BINGO_HOUSE_COINS = 30;
export const BINGO_HOUSE_PLAYERS = 3;
/** Percent of the pot for the first line; the first full card gets the rest. */
export const BINGO_LINE_PERCENT = 25;

/** Draws start on the hour and on the half hour (UTC). */
export const BINGO_EVERY_MS = 30 * 60_000;
/** The line in the game chat goes out this long before a draw. */
export const BINGO_LAST_CALL_MS = 60_000;
/** Cards of a new draw are on sale for at least this long. */
export const BINGO_MIN_SALE_MS = 2 * 60_000;
/** One number after the other. */
export const BINGO_BALL_MS = 4000;

/** A card: 25 numbers row by row, 0 in the middle. */
export type BingoCells = readonly number[];

/** The letter a number is called with: 17 is "I". */
export const bingoLetter = (number: number): BingoLetter =>
	BINGO_LETTERS[Math.floor((number - 1) / BINGO_COLUMN_RANGE)] ?? "O";

const SIDE = Array.from({ length: BINGO_SIZE }, (_, i) => i);

/** Every line of a card, as the places of its cells: rows, columns, corners. */
export const BINGO_LINES: readonly (readonly number[])[] = [
	...SIDE.map((row) => SIDE.map((col) => row * BINGO_SIZE + col)),
	...SIDE.map((col) => SIDE.map((row) => row * BINGO_SIZE + col)),
	SIDE.map((i) => i * BINGO_SIZE + i),
	SIDE.map((i) => i * BINGO_SIZE + (BINGO_SIZE - 1 - i)),
];

/** The start of the next draw that still leaves time to buy cards. */
export const nextBingoStart = (now: Date): Date =>
	new Date(
		Math.ceil((now.getTime() + BINGO_MIN_SALE_MS) / BINGO_EVERY_MS) *
			BINGO_EVERY_MS
	);

/** How many numbers are out at `now` in a draw that began at `startsAt`. */
export function bingoBallsOut(startsAt: Date, now: Date): number {
	const since = now.getTime() - startsAt.getTime();
	if (since < 0) {
		return 0;
	}
	return Math.min(BINGO_NUMBERS, Math.floor(since / BINGO_BALL_MS) + 1);
}

/** What `buying` more cards cost a player who holds `held`. */
export const bingoCost = (held: number, buying: number): number =>
	BINGO_CARD_COINS *
	(Math.max(0, held + buying - BINGO_FREE_CARDS) -
		Math.max(0, held - BINGO_FREE_CARDS));

export interface BingoPot {
	/** For the first full card. */
	full: number;
	/** What the house adds, in `total` already. */
	house: number;
	/** For the first full line. */
	line: number;
	total: number;
}

/** The pot of a draw: the coins paid for cards, and the house's part. */
export function bingoPot(coins: number, players: number): BingoPot {
	const house = players >= BINGO_HOUSE_PLAYERS ? BINGO_HOUSE_COINS : 0;
	const total = coins + house;
	const line = Math.floor((total * BINGO_LINE_PERCENT) / 100);
	return { full: total - line, house, line, total };
}

/**
 * `coins` in even parts for `winners` players. Coins that cannot be split go
 * to the first ones, one each, so the parts are always the whole.
 */
export function bingoShares(coins: number, winners: number): number[] {
	const each = Math.floor(coins / winners);
	const odd = coins - each * winners;
	return Array.from({ length: winners }, (_, i) => each + (i < odd ? 1 : 0));
}

/** The places in the draw of the 75 numbers, first is 1; the free cell is 0. */
function placesOf(order: readonly number[]): Map<number, number> {
	const places = order.map((number, index): [number, number] => [
		number,
		index + 1,
	]);
	return new Map([[0, 0], ...places]);
}

const lastOf = (
	cells: BingoCells,
	at: readonly number[],
	places: Map<number, number>
) =>
	Math.max(
		...at.map((cell) => places.get(cells[cell] ?? -1) ?? Number.MAX_VALUE)
	);

const ALL_CELLS = Array.from(
	{ length: BINGO_SIZE * BINGO_SIZE },
	(_, cell) => cell
);

export interface BingoResult {
	/** How many numbers it took to the first full card. */
	fullBall: number;
	/** Players with the first full card, by their place in the list. */
	fullWinners: number[];
	lineBall: number;
	lineWinners: number[];
}

/** Lowest number in `values`, and who has it. */
function firstOf(values: readonly number[]) {
	const ball = Math.min(...values);
	return {
		ball,
		winners: values.flatMap((value, index) => (value === ball ? [index] : [])),
	};
}

/**
 * Who has the first line and the first full card when the numbers come out in
 * `order`. `players` holds the cards of each player; a player counts once, with
 * the best of their cards. Null when nobody has a card.
 */
export function bingoResult(
	players: readonly (readonly BingoCells[])[],
	order: readonly number[]
): BingoResult | null {
	if (!players.some((cards) => cards.length > 0)) {
		return null;
	}
	const places = placesOf(order);
	const best = (of: (cells: BingoCells) => number) =>
		firstOf(players.map((cards) => Math.min(...cards.map(of))));
	const line = best((cells) =>
		Math.min(...BINGO_LINES.map((at) => lastOf(cells, at, places)))
	);
	const full = best((cells) => lastOf(cells, ALL_CELLS, places));
	return {
		fullBall: full.ball,
		fullWinners: full.winners,
		lineBall: line.ball,
		lineWinners: line.winners,
	};
}

/** Cells of a card that are marked once the numbers in `out` are drawn. */
export const bingoMarks = (
	cells: BingoCells,
	out: ReadonlySet<number>
): boolean[] => cells.map((number) => number === 0 || out.has(number));

/** The cells of every full line, for the card on the page. */
export function bingoLineCells(marks: readonly boolean[]): Set<number> {
	return new Set(
		BINGO_LINES.filter((line) => line.every((cell) => marks[cell])).flat()
	);
}

/** Numbers a card still misses: for its best line, and for the whole card. */
export function bingoMissing(marks: readonly boolean[]) {
	const open = (at: readonly number[]) =>
		at.filter((cell) => !marks[cell]).length;
	return {
		full: open(ALL_CELLS),
		line: Math.min(...BINGO_LINES.map(open)),
	};
}
