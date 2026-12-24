/**
 * The rows of the GIF picker (#239), without React (unit-tested). Every GIF
 * keeps its shape: in a wrapping row each one grows by its own width over
 * height, so all of a row end up equally tall, in the provider's order.
 */

/** Past these a GIF is cut a little, so it does not take a row or a sliver. */
const SHAPE_MIN = 0.6;
const SHAPE_MAX = 2.4;

/** Width over height, as the grid shows it. */
export const gifShape = (width: number, height: number): number =>
	width > 0 && height > 0
		? Math.min(SHAPE_MAX, Math.max(SHAPE_MIN, width / height))
		: 1;

export interface GifBox {
	left: number;
	top: number;
	width: number;
}

/** Boxes of one row start at the same height, give or take a rounded pixel. */
const ROW_SLACK = 2;

const middle = ({ left, width }: GifBox) => left + width / 2;

/**
 * Where an arrow key goes from box `from`: its index, or null at the edge.
 * Up and down pick the box of the next row that is nearest.
 */
export function gifTowards(
	key: string,
	from: number,
	boxes: readonly GifBox[]
): number | null {
	const here = boxes[from];
	if (!here) {
		return null;
	}
	if (key === "ArrowLeft") {
		return from > 0 ? from - 1 : null;
	}
	if (key === "ArrowRight") {
		return from < boxes.length - 1 ? from + 1 : null;
	}
	if (key !== "ArrowUp" && key !== "ArrowDown") {
		return null;
	}
	const step = key === "ArrowUp" ? -1 : 1;
	let row: number | null = null;
	let best: number | null = null;
	let distance = Number.POSITIVE_INFINITY;
	for (let i = from + step; i >= 0 && i < boxes.length; i += step) {
		const box = boxes[i];
		if (!box || Math.abs(box.top - here.top) <= ROW_SLACK) {
			continue;
		}
		row ??= box.top;
		if (Math.abs(box.top - row) > ROW_SLACK) {
			break;
		}
		const away = Math.abs(middle(box) - middle(here));
		if (away < distance) {
			best = i;
			distance = away;
		}
	}
	return best;
}
