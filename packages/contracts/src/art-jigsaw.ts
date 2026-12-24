// The cut of an art piece jigsaw (#301): three rows of three pieces with tabs
// that fit into each other. One shape for the pictures of the items (cut by
// apps/web scripts/item-art/cut-art-pieces.ts) and for the jigsaw on the page,
// so a piece looks the same in both. Pure functions, in the pixels of the
// 1440 x 810 pictures.

export const JIGSAW_COLUMNS = 3;
export const JIGSAW_ROWS = 3;
export const JIGSAW_WIDTH = 1440;
export const JIGSAW_HEIGHT = 810;

const CELL_WIDTH = JIGSAW_WIDTH / JIGSAW_COLUMNS;
const CELL_HEIGHT = JIGSAW_HEIGHT / JIGSAW_ROWS;
/** The size of a tab; it reaches 1.2 times this out of its piece. */
const TAB = 58;
/** Room around a piece's cell for its tabs. */
const PAD = 80;

type Point = readonly [x: number, y: number];

/** The cuts between the columns, by row: true is a tab to the right. */
const RIGHT_TABS: readonly (readonly boolean[])[] = [
	[true, false],
	[false, true],
	[true, true],
];
/** The cuts between the rows, by the row above: true is a tab downwards. */
const DOWN_TABS: readonly (readonly boolean[])[] = [
	[false, true, true],
	[true, false, true],
];

/**
 * A tab, as steps along the cut and out of it, both in tab sizes: where it
 * starts, then the curves (two handles and an end each) round the knob.
 */
const KNOB: readonly Point[] = [
	[-1.1, 0],
	[-0.25, 0.02],
	[-0.2, 0.15],
	[-0.42, 0.45],
	[-0.78, 0.95],
	[-0.42, 1.2],
	[0, 1.2],
	[0.42, 1.2],
	[0.78, 0.95],
	[0.42, 0.45],
	[0.2, 0.15],
	[0.25, 0.02],
	[1.1, 0],
];

/** One side of a piece: its two corners, with the knob between them. */
function side(from: Point, to: Point, out: Point | null): Point[] {
	if (!out) {
		return [from, to];
	}
	const [x, y] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
	const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
	const along: Point = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
	const knob = KNOB.map(
		([step, height]): Point => [
			x + (along[0] * step + out[0] * height) * TAB,
			y + (along[1] * step + out[1] * height) * TAB,
		]
	);
	return [from, ...knob, to];
}

/** The cut to the right of a piece, from top to bottom. */
function rightSide(column: number, row: number): Point[] {
	const x = (column + 1) * CELL_WIDTH;
	const tab = column < 0 ? undefined : RIGHT_TABS[row]?.[column];
	return side(
		[x, row * CELL_HEIGHT],
		[x, (row + 1) * CELL_HEIGHT],
		tab === undefined ? null : [tab ? 1 : -1, 0]
	);
}

/** The cut under a piece, from left to right. */
function bottomSide(column: number, row: number): Point[] {
	const y = (row + 1) * CELL_HEIGHT;
	const tab = row < 0 ? undefined : DOWN_TABS[row]?.[column];
	return side(
		[column * CELL_WIDTH, y],
		[(column + 1) * CELL_WIDTH, y],
		tab === undefined ? null : [0, tab ? 1 : -1]
	);
}

const text = (points: readonly Point[]): string =>
	points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");

/** One side as path commands, after its first corner. */
function drawn(points: readonly Point[]): string {
	const [, start, ...rest] = points;
	const end = rest.at(-1);
	if (!(start && end)) {
		return start ? `L${text([start])}` : "";
	}
	return `L${text([start])}C${text(rest.slice(0, -1))}L${text([end])}`;
}

export interface JigsawBox {
	height: number;
	width: number;
	x: number;
	y: number;
}

export interface JigsawPiece {
	/** The piece with room for every tab, for its own picture. */
	box: JigsawBox;
	/** The middle of the piece without its tabs. */
	centre: { x: number; y: number };
	/** The outline, as an SVG path in the pixels of the whole picture. */
	path: string;
}

/** Piece `index`, from 0: left to right, then the row below. */
export function jigsawPiece(index: number): JigsawPiece {
	const column = index % JIGSAW_COLUMNS;
	const row = Math.floor(index / JIGSAW_COLUMNS);
	const [x, y] = [column * CELL_WIDTH, row * CELL_HEIGHT];
	const sides = [
		bottomSide(column, row - 1),
		rightSide(column, row),
		bottomSide(column, row).reverse(),
		rightSide(column - 1, row).reverse(),
	];
	return {
		box: {
			height: CELL_HEIGHT + PAD * 2,
			width: CELL_WIDTH + PAD * 2,
			x: x - PAD,
			y: y - PAD,
		},
		centre: { x: x + CELL_WIDTH / 2, y: y + CELL_HEIGHT / 2 },
		path: `M${text([[x, y]])}${sides.map(drawn).join("")}Z`,
	};
}

/** Every piece, in order. */
export const JIGSAW_PIECES: readonly JigsawPiece[] = Array.from(
	{ length: JIGSAW_COLUMNS * JIGSAW_ROWS },
	(_, index) => jigsawPiece(index)
);
