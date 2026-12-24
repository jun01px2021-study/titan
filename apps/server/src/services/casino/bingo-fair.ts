// What a bingo draw takes from its seed (#220). The order of all 75 numbers is
// the result of the draw: it is fixed, and its hash is shown, before the first
// card (./table-fair.ts). Every card is dealt from the server seed too, by its
// own number in the draw, so both can be checked once the seed is out.
import { createHmac } from "node:crypto";
import {
	BINGO_COLUMN_RANGE,
	BINGO_FREE_CELL,
	BINGO_LETTERS,
	BINGO_NUMBERS,
	BINGO_SIZE,
} from "@hype/contracts/bingo-rules";
import { randomInt } from "@hype/db/lib/fair";

/** All numbers in a random order (Fisher-Yates). */
export function newBingoOrder(): number[] {
	const order = Array.from({ length: BINGO_NUMBERS }, (_, i) => i + 1);
	for (let i = order.length - 1; i > 0; i -= 1) {
		const j = randomInt(0, i + 1);
		[order[i], order[j]] = [order[j] ?? 0, order[i] ?? 0];
	}
	return order;
}

/** The order as it is hashed and stored: "17,3,64,...". */
export const orderText = (order: readonly number[]): string => order.join(",");

export const orderOf = (result: string): number[] =>
	result.split(",").map(Number);

/** Five numbers of one column; each takes four bytes of the column's HMAC. */
function column(
	serverSeed: string,
	round: number,
	card: number,
	index: number
): number[] {
	const bytes = createHmac("sha256", serverSeed)
		.update(`${round}-${card}-${BINGO_LETTERS[index]}`)
		.digest();
	const left = Array.from(
		{ length: BINGO_COLUMN_RANGE },
		(_, i) => index * BINGO_COLUMN_RANGE + i + 1
	);
	return Array.from({ length: BINGO_SIZE }, (_, row) => {
		const at = bytes.readUInt32BE(row * 4) % left.length;
		return left.splice(at, 1)[0] ?? 0;
	});
}

/** The 25 cells of card `card` in draw `round`, row by row. */
export function bingoCells(
	serverSeed: string,
	round: number,
	card: number
): number[] {
	const columns = BINGO_LETTERS.map((_, index) =>
		column(serverSeed, round, card, index)
	);
	return Array.from({ length: BINGO_SIZE * BINGO_SIZE }, (_, cell) =>
		cell === BINGO_FREE_CELL
			? 0
			: (columns[cell % BINGO_SIZE]?.[Math.floor(cell / BINGO_SIZE)] ?? 0)
	);
}
