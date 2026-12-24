// Where the camera of a moving avatar looks (merc-film.ts): a square around
// the head and shoulders that goes with the head through the whole clip. It
// keeps one size, so he does not breathe in and out, moves softly, and never
// cuts the face or the hat, also where the picture is round. A pose that holds a hand up gets a wider square.
// Plain numbers, no three.js.

interface Spot {
	x: number;
	y: number;
}

/** The head at one moment, on the picture of all of him (y goes down). */
export interface HeadMoment {
	/** The box of the head with everything worn on it. */
	box: { bottom: number; left: number; right: number; top: number };
	chest: Spot;
	/** The hands held up over his chest. */
	hands: readonly Spot[];
	/** The head's own joint. */
	head: Spot;
}

/** The square to draw, by its top left corner. */
export interface Crop {
	side: number;
	x: number;
	y: number;
}

/** The side of the square over his height, as on the still (bust-cut.ts). */
const SIDE = 0.46;
/** The same at most, for hands held up. */
const WIDEST = 0.68;
/** How far the top of the hat is from the middle of the square, over its
 * side: the rest is the room over it. */
const TOP = 0.38;
/** The smallest room beside the head, over the side. */
const MARGIN = 0.03;
/** The head stays within this far of the middle, over the side: an avatar is
 * round, often with a frame over its edge, so the corners do not count. */
const ROUND = 0.42;
/** A hand reaches past its joint, over his height. */
const HAND = 0.06;
/** How far the chest has to be under the head before the square moves down to
 * it, over his height: seen from above or in a flip it stays on the head. */
const NECK = 0.12;
/** The part of the clip a hand must be in view for, of the time it is up. */
const HANDS_SEEN = 0.75;
/** How softly the square follows, in seconds. */
const SOFT = 0.35;

/** The middle of a square of this side at one moment. */
function middleOf(
	{ box, chest, head }: HeadMoment,
	side: number,
	tall: number
) {
	const down = { x: chest.x - head.x, y: chest.y - head.y };
	const length = Math.hypot(down.x, down.y);
	const half = Math.max(box.right - box.left, box.bottom - box.top) / 2;
	const shift =
		length > 0
			? (Math.max(0, side * TOP - half) * Math.min(1, length / (tall * NECK))) /
				length
			: 0;
	return {
		x: (box.left + box.right) / 2 + down.x * shift,
		y: (box.top + box.bottom) / 2 + down.y * shift,
	};
}

/** The side that holds the hands he has up; 0 without. */
function sideForHands(moments: readonly HeadMoment[], tall: number): number {
	const needs = moments
		.map((moment) => {
			const middle = middleOf(moment, tall * SIDE, tall);
			const reach = moment.hands.map(
				({ x, y }) =>
					Math.max(Math.abs(x - middle.x), Math.abs(y - middle.y)) + tall * HAND
			);
			return 2 * Math.max(0, ...reach);
		})
		.sort((a, b) => a - b);
	return needs[Math.floor((needs.length - 1) * HANDS_SEEN)] ?? 0;
}

/** The values with the jitter out of them; a loop goes on past its end. */
export function soften(
	values: readonly number[],
	sigma: number,
	loops: boolean
): number[] {
	const count = values.length;
	const reach = Math.min(Math.ceil(sigma * 3), loops ? count : count - 1);
	if (reach < 1) {
		return [...values];
	}
	return values.map((_, at) => {
		let sum = 0;
		let weights = 0;
		for (let step = -reach; step <= reach; step += 1) {
			const index = loops
				? (((at + step) % count) + count) % count
				: Math.min(count - 1, Math.max(0, at + step));
			const weight = Math.exp(-(step * step) / (2 * sigma * sigma));
			sum += (values[index] ?? 0) * weight;
			weights += weight;
		}
		return sum / weights;
	});
}

/** A middle moved so that all of the head is in the circle inside the square;
 * the head's own middle when it is larger than that. */
function hold(middle: Spot, box: HeadMoment["box"], side: number): Spot {
	const own = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 };
	const half = Math.max(box.right - box.left, box.bottom - box.top) / 2;
	const [x, y] = [middle.x - own.x, middle.y - own.y];
	const share = Math.min(
		1,
		Math.max(0, side * ROUND - half) / Math.max(1, Math.hypot(x, y))
	);
	return { x: own.x + x * share, y: own.y + y * share };
}

/**
 * The square of each moment. `tall` is his height on the same picture,
 * `perSecond` how many moments a second has, `loops` whether the last is
 * followed by the first.
 */
export function headCrops(
	moments: readonly HeadMoment[],
	{
		loops,
		perSecond,
		tall,
	}: { loops: boolean; perSecond: number; tall: number }
): Crop[] {
	const largest = Math.max(
		0,
		...moments.map(({ box }) =>
			Math.max(box.right - box.left, box.bottom - box.top)
		)
	);
	const side = Math.max(
		tall * SIDE,
		largest / (1 - 2 * MARGIN),
		Math.min(tall * WIDEST, sideForHands(moments, tall))
	);
	const middles = moments.map((moment) => middleOf(moment, side, tall));
	const sigma = SOFT * perSecond;
	const xs = soften(
		middles.map(({ x }) => x),
		sigma,
		loops
	);
	const ys = soften(
		middles.map(({ y }) => y),
		sigma,
		loops
	);
	return moments.map(({ box }, index) => {
		const middle = hold({ x: xs[index] ?? 0, y: ys[index] ?? 0 }, box, side);
		return { side, x: middle.x - side / 2, y: middle.y - side / 2 };
	});
}

/** The frames of a clip as a film. */
export interface FilmPlan {
	/** Moments at the end that are blended into the first ones, because the
	 * film stops before the clip does; 0 for a whole clip, which loops. */
	blend: number;
	/** How many pictures the film has. */
	frames: number;
	/** The second of the clip to draw, one for each picture, then `blend`
	 * more. */
	moments: number[];
	/** The film's length in milliseconds, in whole tenths of a second. */
	ms: number;
}

/** Pictures a second. */
const RATE = 12;
/** Pictures in a row of the sheet: a film has whole rows. */
export const FILM_COLUMNS = 8;
const FEWEST = 16;
const MOST = 96;
/** Pictures in which a cut film goes from its end into its start. */
const BLEND = 4;
/** A shorter clip plays more than once in the film. */
const SHORTEST_SECONDS = 1;

/** The film of a clip of this many seconds. */
export function filmPlan(duration: number): FilmPlan {
	const longest = MOST / RATE;
	if (duration > longest) {
		return {
			blend: BLEND,
			frames: MOST,
			moments: Array.from({ length: MOST + BLEND }, (_, i) =>
				Math.min(duration, i / RATE)
			),
			ms: longest * 1000,
		};
	}
	const seconds =
		duration * Math.max(1, Math.ceil(SHORTEST_SECONDS / duration));
	const rows = Math.round((seconds * RATE) / FILM_COLUMNS);
	const frames = Math.min(MOST, Math.max(FEWEST, rows * FILM_COLUMNS));
	return {
		blend: 0,
		frames,
		moments: Array.from(
			{ length: frames },
			(_, i) => ((seconds * i) / frames) % duration
		),
		ms: Math.round(seconds * 10) * 100,
	};
}
