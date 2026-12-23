/*
 * Where each picture sits in the card stack, and the small rules around it.
 * Ported from Update Night's attachment carousel, itself adapted from
 * Bencho's Carousel block (MIT, Lorenzo Cabra,
 * https://github.com/cabralorenzo/bencho, see LICENSE in this folder).
 *
 * The pictures sit on a ring seen slightly from above: the front one is full
 * size, the others stand behind it, smaller and higher, so their top edges
 * show over it. A turn moves every picture one place round the ring.
 *
 * `turn` counts steps and is never wrapped: 0 puts the first picture in
 * front, 1.5 is half way between the second and the third. Lengths are
 * fractions of a card, written as percentages of the slot, so nothing is
 * measured.
 */

/** One picture of a post. Width and height are 0 when unknown. */
export interface StackPhoto {
	alt: string;
	/** Average colour, shown until the picture has loaded. */
	color?: string;
	height: number;
	id: string;
	/** A smaller version for the card, when one is stored. */
	thumb?: string;
	/** The full-size file, for the viewer. */
	url: string;
	width: number;
}

export const clamp = (value: number, low: number, high: number) =>
	Math.min(high, Math.max(low, value));

export const mix = (from: number, to: number, amount: number) =>
	from + (to - from) * amount;

/** The ring holds this many; the rest open from the viewer ("+N"). */
export const RING_MAX = 6;

/*
 * The ring, in card sizes. The front card is as wide as the ring; a card at
 * the back is drawn at BACK_SCALE and sits LEAN card heights higher, so its
 * top edge shows over the front one.
 */
export const BACK_SCALE = 0.6;
export const LEAN = 0.315;

export interface Spot {
	scale: number;
	/** Card widths from the centre of the ring. */
	x: number;
	/** Card heights from the centre of the ring; up is negative. */
	y: number;
	z: number;
}

/** The shape of a ring: how small, how high and how far out its cards go. */
export interface Ring {
	/** Size of a card at the back. */
	back: number;
	/** How much higher a card at the back sits. */
	lean: number;
	/** How far out to each side it reaches, in card widths. */
	orbit: number;
}

/**
 * The ring of `count` pictures. It reaches out only as far as its smaller
 * cards still end inside the front card's width, so a post's pictures start at
 * the edge of its text. In the middle of a turn a card passes that width by at
 * most 4%.
 */
export function photoRing(count: number): Ring {
	const reach = Math.min(1, Math.tan(Math.PI / Math.max(count, 2)));
	return {
		back: BACK_SCALE,
		lean: LEAN,
		orbit: ((1 - BACK_SCALE) / 4) * reach,
	};
}

/** Where picture `index` sits when the stack is at `turn`. */
export function spotOf(
	index: number,
	turn: number,
	count: number,
	ring: Ring = photoRing(count)
): Spot {
	const angle = (index - turn) * ((Math.PI * 2) / count);
	// 1 in front, 0 at the back.
	const near = (Math.cos(angle) + 1) / 2;
	return {
		scale: mix(ring.back, 1, near),
		x: Math.sin(angle) * ring.orbit,
		y: -(1 - near) * ring.lean,
		z: Math.round(near * 100),
	};
}

/**
 * Steps from the front to card `index`, the short way round: 0 in front,
 * 1 the next one, -1 the one before. A stack longer than its ring uses it to
 * place only the cards near the front.
 */
export function ringOffset(index: number, turn: number, count: number): number {
	const steps = (((index - turn) % count) + count) % count;
	return steps > count / 2 ? steps - count : steps;
}

/** The slot's transform for a spot. Percentages are of the card itself. */
export function slotTransform(spot: Spot): string {
	const x = (spot.x * 100).toFixed(2);
	const y = (spot.y * 100).toFixed(2);
	return `translate(-50%, -50%) translate(${x}%, ${y}%) scale(${spot.scale.toFixed(4)})`;
}

/** Index of the picture in front when the stack rests nearest to `turn`. */
export function frontIndex(turn: number, count: number): number {
	const rest = Math.round(turn) % count;
	return rest < 0 ? rest + count : rest;
}

/** How many steps an arrow key turns it: right brings the next picture. */
export function keyStep(key: string): number {
	if (key === "ArrowRight") {
		return 1;
	}
	if (key === "ArrowLeft") {
		return -1;
	}
	return 0;
}

/** The fewest steps, either way round, that bring `target` to the front. */
export function stepsToFront(
	target: number,
	turn: number,
	count: number
): number {
	let steps = (target - frontIndex(turn, count)) % count;
	if (steps > count / 2) {
		steps -= count;
	} else if (steps < -count / 2) {
		steps += count;
	}
	return steps;
}

/** Of a card's width, how far a drag goes to turn one step. */
export const PULL_PER_FRAME = 0.6;
/** How far ahead of the release a throw looks, in milliseconds of travel. */
const TOSS_MS = 150;
/** A flick may carry two pictures; past that you lose your place. */
const MOST_STEPS = 2;

/** Where a released drag comes to rest, rounded to a whole picture. */
export function throwTarget(
	turn: number,
	velocity: number,
	pull: number
): number {
	const carry = clamp((-velocity * TOSS_MS) / pull, -MOST_STEPS, MOST_STEPS);
	return Math.round(turn + carry);
}

/** The picture's own description, or a plain one when the author gave none. */
export function photoAlt(alt: string, index: number, count: number): string {
	return alt.trim() || `Picture ${index + 1} of ${count}`;
}

/** The shape a picture is drawn in until its own is known. */
export const FALLBACK_RATIO = 16 / 9;
/** The tallest box, 4:5 portrait; a taller picture is drawn narrower. */
const TALLEST_BOX = 4 / 5;
/** The widest box, 2:1; a wider panorama fills the width and is shorter. */
const WIDEST_BOX = 2;
/**
 * How much wider than the box the widest picture may be: a card behind
 * stands about half the box's height up, so a front card at least 1 / 1.8
 * of the box's height still reaches it and no gap opens between them.
 */
const WIDE_SLACK = 1.8;

/** A picture's own shape, width over height, or null when it is unknown. */
export function photoRatio(width: number, height: number): number | null {
	return width > 0 && height > 0 ? width / height : null;
}

/**
 * The box every picture of a post is drawn in, kept between 4:5 and 2:1.
 * Each picture keeps its own shape inside it and is never cut: a wider one is
 * shorter than the box, a taller one narrower. The box is as tall as the
 * tallest picture, but no taller than lets the widest one, in front, still
 * reach the cards behind it.
 */
export function boxRatio(ratios: readonly number[]): number {
	if (ratios.length === 0) {
		return FALLBACK_RATIO;
	}
	const tallest = Math.min(...ratios);
	const widest = Math.max(...ratios) / WIDE_SLACK;
	return clamp(Math.max(tallest, widest), TALLEST_BOX, WIDEST_BOX);
}
