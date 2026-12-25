// Who is in Monoculus over Eyeaduct (living-eyeaduct.ts, #1836): the eye with
// the poses it has in the game, the hole it came through, and its rocket.
import {
	between,
	type Cell,
	DOT,
	dotOf,
	part,
	type Spot,
	soft,
	stamp,
	swell,
} from "./living-parts";

type Pen = CanvasRenderingContext2D;

export interface EyeView {
	/** Where the rocket goes: over the bow to where it bursts. */
	bow: Spot;
	burst: Spot;
	/** The middle of the eye, and how wide its cell on the sheet is here. */
	eye: Spot;
	size: number;
	tall: number;
	wide: number;
}

/** A pose on the sheet and how many seconds it stays. */
type Step = readonly [pose: number, seconds: number];
type Look = readonly Step[];

const EYE = 360;
/** How many poses are next to each other on a sheet (`NIGHT_ACROSS` and
 * `DAY_ACROSS` in tools/theme-art/arts). */
const NIGHT_ACROSS = 5;
const DAY_ACROSS = 4;
/** Seconds in which one pose turns into the next. */
const BLEND = 0.11;
const ROCKET: Cell = [0, 0, 240, 134];
const PORTAL: Cell = [0, 0, 512, 512];
/** How large the portal is, by the eye's cell (`PORTAL` in the art). */
const PORTAL_WIDE = 1.95;

const BLINK: Look = [
	[20, 0.06],
	[19, 0.12],
	[21, 0.08],
];
/** What it does by night between two shots. */
export const GLANCES: readonly Look[] = [
	[...BLINK, [0, 1.6]],
	// To its left and back, with a blink on the way.
	[
		[1, 0.12],
		[2, 0.16],
		[3, 1.7],
		[4, 0.1],
		[5, 1],
	],
	[
		[7, 0.1],
		[8, 0.5],
		[9, 1.1],
		[10, 0.7],
		[11, 0.14],
		[12, 1],
	],
	// All around.
	[
		[7, 0.1],
		[9, 0.9],
		[11, 0.12],
		[12, 0.3],
		[13, 0.25],
		[14, 0.7],
		[15, 0.1],
		[16, 1.1],
		[17, 0.8],
		[18, 0.6],
		...BLINK,
		[0, 1.4],
	],
];
/** It squints, tears its lid open, shoots, and calms down. */
export const RAGE: Look = [
	[22, 0.3],
	[23, 0.35],
	[24, 0.55],
	[25, 0.09],
	[26, 0.45],
	[27, 1.9],
	[28, 0.2],
	[29, 0.24],
	[0, 1.2],
];
/** Seconds into its rage when the lid is open and the rocket leaves. */
export const SHOT = 1.42;
export const WIDE_OPEN = 27;

export const TIRED = 7;
/** By day it nods off, and starts up again. */
export const NOD: Look = [
	[2, 0.4],
	[3, 0.35],
	[4, 3.2],
	[5, 0.4],
	[6, 0.35],
	[TIRED, 2],
];
/** The sun wakes it: it looks at who is there, and gets tired again. */
export const AWAKE: Look = [
	[1, 0.25],
	[0, 1.9],
	[1, 0.13],
	[4, 0.12],
	[1, 0.13],
	[0, 2.3],
	[1, 0.6],
	[TIRED, 2],
];

/** Goes through the poses of one look after another. */
export function eyeOf(first: number) {
	let look: Look = [[first, 1]];
	let at = 0;
	let since = 0;
	let before = first;
	let now = first;
	return {
		/** Nothing is left of this look: it keeps its last pose. */
		done: () => at >= look.length,
		draw: (
			pen: Pen,
			sheet: HTMLImageElement,
			night: boolean,
			place: { turn: number; wide: number; x: number; y: number }
		) => {
			const across = night ? NIGHT_ACROSS : DAY_ACROSS;
			const cell = (pose: number): Cell => [
				(pose % across) * EYE,
				Math.floor(pose / across) * EYE,
				EYE,
				EYE,
			];
			const mixed = part(since / BLEND);
			if (mixed < 1) {
				stamp(pen, sheet, cell(before), place);
			}
			stamp(pen, sheet, cell(now), { ...place, alpha: mixed });
		},
		move: (dt: number) => {
			since += dt;
			const [, stay = 0] = look[at] ?? [];
			if (at >= look.length || since < stay) {
				return;
			}
			at += 1;
			const [pose] = look[at] ?? [];
			if (pose !== undefined) {
				before = now;
				now = pose;
				since = 0;
			}
		},
		play: (next: Look) => {
			look = next;
			at = 0;
			since = 0;
			before = now;
			now = next[0]?.[0] ?? now;
		},
	};
}

/** The hole behind it, which opens and winds shut. */
export function portalOf({ eye, size }: EyeView) {
	const halo = dotOf("#7a5cff");
	let open = 0;
	let goal = 0;
	return {
		draw: (pen: Pen, clock: number, sheet: HTMLImageElement) => {
			if (open < 0.01) {
				return;
			}
			const [x, y] = eye;
			const wide = size * PORTAL_WIDE * (0.25 + 0.75 * open);
			stamp(pen, halo, DOT, { alpha: open * 0.45, wide: wide * 1.7, x, y });
			stamp(pen, sheet, PORTAL, {
				alpha: open * 0.92,
				turn: -clock * 0.8 - open * 2,
				wide,
				x,
				y,
			});
			// A second one winds faster in its middle.
			stamp(pen, sheet, PORTAL, {
				alpha: open * 0.5,
				turn: -clock * 1.7,
				wide: wide * 0.72,
				x,
				y,
			});
		},
		move: (dt: number) => {
			open += (goal - open) * (1 - Math.exp(-(goal ? 3.2 : 1.7) * dt));
		},
		open: () => open,
		set: (next: number, at = open) => {
			goal = next;
			open = at;
		},
	};
}

/** Its rocket, an eye of its own, with a tail of light. */
export function rocketOf({ bow, burst, eye, size }: EyeView) {
	const FLIGHT = 1.15;
	const TAIL = 26;
	const violet = dotOf("#a98bff");
	const green = dotOf("#8effa8");
	let start = Number.POSITIVE_INFINITY;
	let hit = true;
	const way = (gone: number): Spot => {
		const [a, b, c] = [(1 - gone) ** 2, 2 * gone * (1 - gone), gone ** 2];
		return [
			a * eye[0] + b * bow[0] + c * burst[0],
			a * eye[1] + b * bow[1] + c * burst[1],
		];
	};
	const flown = (clock: number) => ((clock - start) / FLIGHT) ** 1.25;
	return {
		/** It flies, or its burst still glows. */
		busy: (clock: number) => clock > start && clock < start + FLIGHT + 1.6,
		draw: (pen: Pen, clock: number, sheet: HTMLImageElement) => {
			if (clock <= start) {
				return;
			}
			const age = clock - start;
			const gone = flown(clock);
			for (let i = TAIL; i > 0; i -= 1) {
				const at = gone - i * 0.017;
				if (at > 0 && at < 1) {
					const [x, y] = way(at);
					const share = 1 - i / TAIL;
					stamp(pen, share < 0.6 ? violet : green, DOT, {
						alpha: 0.06 + 0.42 * share,
						wide: size * (0.08 + 0.2 * share),
						x,
						y,
					});
				}
			}
			if (gone < 1) {
				const [x, y] = way(gone);
				const [nextX, nextY] = way(gone + 0.02);
				stamp(pen, sheet, ROCKET, {
					// Its picture flies to the left.
					turn: Math.atan2(y - nextY, x - nextX),
					wide: size * (0.14 + 0.28 * soft(gone * 3)),
					x,
					y,
				});
				return;
			}
			const after = age - FLIGHT;
			const [x, y] = burst;
			stamp(pen, green, DOT, {
				alpha: swell(after, 0.8, 0.05, 0.7),
				wide: size * (0.7 + 1.1 * soft(after * 2.5)),
				x,
				y,
			});
		},
		/** True once, when it hits. */
		hits: (clock: number) => {
			if (hit || clock < start + FLIGHT) {
				return false;
			}
			hit = true;
			return true;
		},
		/** How bright its burst is on the land. */
		light: (clock: number) => {
			const after = clock - start - FLIGHT;
			return after < 0 ? 0 : swell(after, 1.5, 0.05, 1.35);
		},
		shoot: (clock: number) => {
			start = clock;
			hit = false;
		},
	};
}

/** Mist that drifts by, low in front of the eye. */
export const mistOf = ({ eye, size, tall, wide }: EyeView) => ({
	by: [between([0.1, 0.22]) * wide, -between([0, 0.03]) * tall] as Spot,
	from: [
		eye[0] + between([-1.6, 0.4]) * size,
		eye[1] + between([0.6, 1.1]) * size,
	] as Spot,
	life: between([11, 16]),
	wide: between([2, 3.2]) * size,
});
