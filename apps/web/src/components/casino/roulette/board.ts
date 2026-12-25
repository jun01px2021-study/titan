import {
	mergeRouletteBets,
	ROULETTE_SPOTS,
	ROULETTE_WHEEL,
	type RouletteStake,
	type RouletteTable,
	rouletteColour,
	rouletteLimitError,
	rouletteSpot,
	rouletteTotal,
} from "@hype/contracts/roulette-rules";

/** The chips of each table, the smallest first. */
export const ROULETTE_CHIPS: Record<RouletteTable, readonly number[]> = {
	reclaimed: [10, 50, 100, 250, 500],
	refined: [100, 500, 1000, 2500, 5000],
	scrap: [1, 5, 10, 25, 50],
};

/** The board is 5 columns wide: three of numbers, the dozens, the evens. */
export const BOARD_COLUMNS = 5;
/** The zero, twelve rows of numbers and the bets on a column. */
export const BOARD_ROWS = 14;

/** Where a spot is on the board, in cells: its centre and its size. */
export interface BoardPlace {
	h: number;
	id: string;
	w: number;
	x: number;
	y: number;
}

/** Bets on whole rows are on the outer line, clear of the numbers. */
const EDGE = 0;
/** The size of a bet between numbers, for the arrow keys only. */
const SMALL = 0.2;

/** The even bets from top to bottom, two rows each. */
const EVENS = ["low", "even", "red", "black", "odd", "high"];

const trailing = (id: string): number => Number(id.split("-")[1] ?? 0);

/** The centre of a number: the zero spans the three columns. */
const numberX = (n: number): number => (n === 0 ? 1.5 : ((n - 1) % 3) + 0.5);
const numberY = (n: number): number => (n === 0 ? 0.5 : Math.ceil(n / 3) + 0.5);

/** The spots with a field of their own. */
export const BOARD_FIELDS: readonly BoardPlace[] = ROULETTE_SPOTS.flatMap(
	({ id, kind }) => {
		const n = trailing(id);
		if (kind === "straight") {
			const w = n === 0 ? 3 : 1;
			return [{ h: 1, id, w, x: numberX(n), y: numberY(n) }];
		}
		if (kind === "dozen") {
			return [{ h: 4, id, w: 1, x: 3.5, y: 4 * n - 1 }];
		}
		if (kind === "column") {
			return [{ h: 1, id, w: 1, x: n - 0.5, y: 13.5 }];
		}
		if (kind === "even") {
			return [{ h: 2, id, w: 1, x: 4.5, y: 2 * EVENS.indexOf(id) + 2 }];
		}
		return [];
	}
);

/** The bets next to the zero, which follow no pattern. */
const ZERO_PLACES: Record<string, readonly [x: number, y: number]> = {
	"corner-0": [EDGE, 1],
	"split-0-1": [0.5, 1],
	"split-0-2": [1.5, 1],
	"split-0-3": [2.5, 1],
	"street-0-1-2": [1, 1],
	"street-0-2-3": [2, 1],
};

function betweenCentre(id: string, kind: string): readonly [number, number] {
	const zero = ZERO_PLACES[id];
	if (zero) {
		return zero;
	}
	const n = trailing(id);
	const x = numberX(n);
	const y = numberY(n);
	if (kind === "street") {
		return [EDGE, y];
	}
	if (kind === "line") {
		return [EDGE, y + 0.5];
	}
	if (kind === "corner") {
		return [x + 0.5, y + 0.5];
	}
	const beside = id === `split-${n}-${n + 1}`;
	return beside ? [x + 0.5, y] : [x, y + 0.5];
}

/** The spots on a line between numbers: splits, streets, corners, six lines. */
export const BOARD_BETWEEN: readonly BoardPlace[] = ROULETTE_SPOTS.filter(
	({ kind }) => ["corner", "line", "split", "street"].includes(kind)
).map(({ id, kind }) => {
	const [x, y] = betweenCentre(id, kind);
	return { h: SMALL, id, w: SMALL, x, y };
});

const ARROWS: Readonly<Record<string, readonly [x: number, y: number]>> = {
	ArrowDown: [0, 1],
	ArrowLeft: [-1, 0],
	ArrowRight: [1, 0],
	ArrowUp: [0, -1],
};

/**
 * The spot an arrow key goes to from `fromId`: the nearest one straight in
 * that direction, else the one that is least off. Null for another key and at
 * the edge.
 */
export function placeAfterKey(
	places: readonly BoardPlace[],
	fromId: string,
	key: string
): string | null {
	const from = places.find((place) => place.id === fromId);
	const arrow = ARROWS[key];
	if (!(from && arrow)) {
		return null;
	}
	const [dx, dy] = arrow;
	let best: string | null = null;
	let least = Number.POSITIVE_INFINITY;
	for (const { h, id, w, x, y } of places) {
		const along = (x - from.x) * dx + (y - from.y) * dy;
		if (along < 0.01) {
			continue;
		}
		const off =
			dx === 0 ? Math.abs(x - from.x) - w / 2 : Math.abs(y - from.y) - h / 2;
		const score = along + (off > 0 ? 100 + 10 * off : 0);
		if (score < least) {
			best = id;
			least = score;
		}
	}
	return best;
}

/** Where a pocket is on the wheel, in degrees clockwise from the zero. */
export const pocketAngle = (pocket: number): number =>
	(ROULETTE_WHEEL.indexOf(pocket) * 360) / ROULETTE_WHEEL.length;

/** The turn that brings `pocket` to the top, at least `laps` after `from`. */
export function wheelTurn(from: number, pocket: number, laps: number): number {
	const least = from + laps * 360;
	const rest = -pocketAngle(pocket);
	return rest + Math.ceil((least - rest) / 360) * 360;
}

/** "5K" and "2.5K" on a chip: chips only come in amounts that end in 00. */
export const chipText = (coins: number): string =>
	coins < 1000 ? String(coins) : `${Math.floor(coins / 100) / 10}K`;

/** Why `add` cannot go on the board, or null. */
export function slipError({
	add,
	balance,
	placed,
	slip,
	table,
}: {
	add: readonly RouletteStake[];
	/** Null while it is not known, and for a visitor. */
	balance: number | null;
	/** Bets of this round the server already holds. */
	placed: readonly RouletteStake[];
	slip: readonly RouletteStake[];
	table: RouletteTable;
}): string | null {
	const limit = rouletteLimitError(
		table,
		mergeRouletteBets([...placed, ...slip, ...add])
	);
	if (limit) {
		return limit;
	}
	if (balance !== null && rouletteTotal(slip) + rouletteTotal(add) > balance) {
		return "You do not have enough lucky coins for that.";
	}
	return null;
}

/** What a screen reader hears on a spot. */
export function spotLabel(id: string, placed: number, extra: number): string {
	const on = rouletteSpot(id);
	if (!on) {
		return id;
	}
	const parts = [on.label];
	if (on.kind === "straight") {
		parts.push(rouletteColour(on.numbers[0] ?? 0));
	}
	parts.push(`pays ${on.pays} to 1`);
	if (placed > 0) {
		parts.push(`${placed} coins on it`);
	}
	if (extra > 0) {
		parts.push(`${extra} coins not placed yet`);
	}
	return parts.join(", ");
}

/** "17 black", "0 green". */
export const pocketWords = (pocket: number): string =>
	`${pocket} ${rouletteColour(pocket)}`;
