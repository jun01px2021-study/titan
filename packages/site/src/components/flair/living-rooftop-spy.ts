// The Spy of living-rooftop.ts (#1836). He leans at a chimney and smokes with
// the game's own gesture; now and then he cloaks away in a shimmer and comes
// back at another one. His poses are drawn by tools/theme-art, with his shadow
// and what the wet floor shows of him.
import {
	between,
	type Cell,
	DOT,
	dotOf,
	part,
	repeat,
	type Spot,
	soft,
	stamp,
	swell,
} from "./living-parts";

export type Place = "left" | "middle" | "right";
/** From the pixels of a cell to those of the layers, as `setTransform`. */
export type Placed = readonly [
	a: number,
	b: number,
	c: number,
	d: number,
	e: number,
	f: number,
];
export type Stand = readonly [place: Place, placed: Placed];

interface Sheet {
	/** The open case with his disguises, in the pixels of a cell. */
	case: Spot;
	cell: Spot;
	/** The burning end of the cigarette in each pose. */
	tips: readonly Spot[];
}

const SHEETS: Readonly<Record<Place, Sheet>> = {
	left: {
		case: [18, 174],
		cell: [186, 443],
		tips: [
			[146, 205],
			[108, 185],
			[80, 146],
			[74, 106],
			[70, 78],
			[71, 54],
			[69, 34],
			[71, 31],
			[66, 69],
			[67, 139],
			[125, 196],
			[148, 206],
		],
	},
	middle: {
		case: [20, 186],
		cell: [200, 477],
		tips: [
			[158, 222],
			[114, 200],
			[84, 158],
			[78, 115],
			[74, 85],
			[77, 58],
			[74, 36],
			[77, 34],
			[70, 74],
			[70, 150],
			[134, 212],
			[158, 222],
		],
	},
	right: {
		case: [23, 170],
		cell: [167, 424],
		tips: [
			[142, 190],
			[114, 174],
			[94, 138],
			[89, 101],
			[79, 74],
			[71, 52],
			[65, 32],
			[66, 30],
			[69, 66],
			[78, 133],
			[125, 184],
			[142, 191],
		],
	},
};
const NOWHERE: Spot = [0, 0];
/** From the cigarette he smokes to his mouth when he breathes out. */
const MOUTH: Spot = [7, 15];
const ACROSS = 6;
/** So much of a cell is he himself: his mirrored picture is under it. */
const FEET = 0.79;

/** The gesture: seconds, and the pose he has then. 5 is at his mouth, in 6 his
 * hand is down and the cigarette stays, from 7 on it goes down again. */
const GESTURE = [
	[0, 0],
	[0.16, 1],
	[0.28, 2],
	[0.4, 3],
	[0.54, 4],
	[0.72, 5],
	[1.05, 5],
	[1.3, 6],
	[2.7, 6],
	[2.95, 7],
	[3.15, 7],
	[3.3, 8],
	[3.44, 9],
	[3.58, 10],
	[3.78, 11],
	[4.1, 12],
] as const;
const SMOKED = 4.1;
const POSES = 12;
/** He breathes in, and out again. */
const DRAWN = 1.7;
const BLOWN = 3.2;

/** Seconds of the cloak: he fades, nobody is there, he is back. */
const GONE = 1.5;
const AWAY = [1, 2] as const;
const BACK = 1.3;
const SLICE = 6;
const SMOKE: Cell = [0, 0, 64, 64];

/** A soft puff of smoke, drawn once. */
function puffOf(colour: string) {
	const puff = document.createElement("canvas");
	puff.width = 64;
	puff.height = 64;
	const pen = puff.getContext("2d");
	if (pen) {
		const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
		fade.addColorStop(0, `rgb(${colour} / 0.7)`);
		fade.addColorStop(0.45, `rgb(${colour} / 0.3)`);
		fade.addColorStop(1, `rgb(${colour} / 0)`);
		pen.fillStyle = fade;
		pen.fillRect(0, 0, 64, 64);
	}
	return puff;
}

/** The two poses between which he is, and how far on to the second. */
function poseAt(age: number) {
	for (const [i, [start, from]] of GESTURE.entries()) {
		const [end, to] = GESTURE[i + 1] ?? [start, from];
		if (age >= start && age < end) {
			const more = to === from ? 0 : (age - start) / (end - start);
			return { from, more, to: to % POSES };
		}
	}
	return { from: 0, more: 0, to: 0 };
}

const apply = ([a, b, c, d, e, f]: Placed, [x, y]: Spot): Spot => [
	a * x + c * y + e,
	b * x + d * y + f,
];

function drawCell(
	pen: CanvasRenderingContext2D,
	sheet: CanvasImageSource,
	[wide, tall]: Spot,
	pose: number,
	alpha: number
) {
	pen.globalAlpha = part(alpha);
	pen.drawImage(
		sheet,
		(pose % ACROSS) * wide,
		Math.floor(pose / ACROSS) * tall,
		wide,
		tall,
		0,
		0,
		wide,
		tall
	);
}

/** Him in a moment of the gesture, between two of its poses. */
function drawPose(
	pen: CanvasRenderingContext2D,
	sheet: HTMLImageElement,
	cell: Spot,
	age: number
) {
	const { from, more, to } = poseAt(age);
	// The one under it stays whole, so nothing shows through.
	drawCell(pen, sheet, cell, from, more < 0.5 ? 1 : 2 - 2 * more);
	if (more > 0.01) {
		drawCell(pen, sheet, cell, to, 2 * more);
	}
}

/** His outline in the red of his team, for the shimmer of the cloak. */
function tintOf(sheet: HTMLImageElement, [wide, tall]: Spot) {
	const tint = document.createElement("canvas");
	tint.width = wide;
	tint.height = Math.round(tall * FEET);
	const pen = tint.getContext("2d");
	if (pen) {
		drawCell(pen, sheet, [wide, tall], 0, 1);
		pen.globalCompositeOperation = "source-in";
		pen.globalAlpha = 1;
		pen.fillStyle = "#c8452f";
		pen.fillRect(0, 0, wide, tall);
	}
	return tint;
}

/** Half cloaked: thin rows of him that swim, the lower ones gone first. */
function drawCloaked(
	pen: CanvasRenderingContext2D,
	sheet: HTMLImageElement,
	tint: HTMLCanvasElement,
	[wide, tall]: Spot,
	{ clock, shown }: { clock: number; shown: number }
) {
	const loose = 1 - shown;
	const glow = 4 * shown * loose;
	for (let top = 0; top < tall; top += SLICE) {
		const high = Math.min(SLICE, tall - top);
		const down = top / tall;
		const wave =
			Math.sin(top * 0.13 - clock * 11) + Math.sin(top * 0.047 + clock * 7);
		const x = wave * loose * wide * 0.045;
		const here = soft(shown * 1.7 - down * 0.7);
		pen.globalAlpha = here;
		pen.drawImage(sheet, 0, top, wide, high, x, top, wide, high);
		if (top + high <= tint.height) {
			pen.globalAlpha = part(glow * (0.16 + 0.1 * wave));
			pen.drawImage(tint, 0, top, wide, high, -x, top, wide, high);
		}
	}
}

export function createSpy(stands: readonly Stand[], few: boolean) {
	const smokes = repeat([3.5, 7], 5);
	const leaves = repeat([15, 27], 11);
	const wisp = repeat(few ? [0.3, 0.5] : [0.14, 0.26]);
	const ember = dotOf("#ff8a3c");
	const shine = dotOf("#7fe6dc");
	const smoke = { day: puffOf("250 250 246"), night: puffOf("214 208 208") };
	const tints = new Map<HTMLImageElement, HTMLCanvasElement>();
	let puffs: {
		born: number;
		by: Spot;
		from: Spot;
		life: number;
		wide: number;
	}[] = [];
	let at = stands.length - 1;
	/** When he lifted the cigarette, left, and is or was back. */
	let lifted = Number.NEGATIVE_INFINITY;
	let left = Number.NEGATIVE_INFINITY;
	let back = 1.8;
	let blown = true;
	/** He left, and still has to change his chimney. */
	let moves = false;

	const stand = () => stands[at];
	const shownAt = (clock: number) =>
		clock < back
			? 1 - soft((clock - left) / GONE)
			: soft((clock - back) / BACK);
	const tipAt = ([place]: Stand, clock: number): Spot => {
		const { from, more, to } = poseAt(clock - lifted);
		const { tips } = SHEETS[place];
		const a = tips[from] ?? NOWHERE;
		const b = tips[to] ?? NOWHERE;
		return [a[0] + (b[0] - a[0]) * more, a[1] + (b[1] - a[1]) * more];
	};
	const puff = (clock: number, from: Spot, scale: number, strong: boolean) => {
		puffs.push({
			born: clock,
			by: strong
				? [between([22, 64]) * scale, between([-20, 6]) * scale]
				: [between([-6, 8]) * scale, between([-52, -34]) * scale],
			from,
			life: strong ? between([1.5, 2.6]) : between([1.2, 2]),
			wide: (strong ? between([22, 40]) : between([8, 14])) * scale,
		});
	};

	const breathe = (clock: number, [place, placed]: Stand, scale: number) => {
		const [x, y] = SHEETS[place].tips[6] ?? NOWHERE;
		const mouth: Spot = [x + MOUTH[0], y + MOUTH[1]];
		for (let i = 0; i < (few ? 4 : 7); i += 1) {
			puff(clock + i * 0.05, apply(placed, mouth), scale, true);
		}
	};
	/** Once nobody can see it, he goes to the next chimney. */
	const change = (clock: number) => {
		if (moves && clock - left > GONE) {
			moves = false;
			at = (at + 1) % stands.length;
		}
	};

	const drawLights = (
		pen: CanvasRenderingContext2D,
		stood: Stand,
		clock: number,
		power: number
	) => {
		const [place, placed] = stood;
		const scale = Math.sqrt(Math.abs(placed[0] * placed[3]));
		const age = clock - lifted;
		const heat = 0.55 + 0.45 * swell(age - DRAWN + 0.9, 1.6, 0.5);
		const [tipX, tipY] = apply(placed, tipAt(stood, clock));
		const [caseX, caseY] = apply(placed, SHEETS[place].case);
		pen.globalCompositeOperation = "lighter";
		stamp(pen, shine, DOT, {
			alpha: power * (0.34 + 0.06 * Math.sin(clock * 2.3)),
			wide: 44 * scale,
			x: caseX,
			y: caseY,
		});
		stamp(pen, ember, DOT, {
			alpha: power * heat,
			wide: (12 + 12 * heat) * scale,
			x: tipX,
			y: tipY,
		});
		pen.globalCompositeOperation = "source-over";
	};

	const drawSmoke = (
		pen: CanvasRenderingContext2D,
		clock: number,
		night: boolean
	) => {
		for (const { born, by, from, life, wide } of puffs) {
			const age = clock - born;
			const gone = part(age / life);
			const slow = 1 - (1 - gone) ** 2;
			stamp(pen, night ? smoke.night : smoke.day, SMOKE, {
				alpha: 0.75 * swell(age, life, 0.12, life * 0.8),
				wide: wide * (0.35 + slow),
				x: from[0] + by[0] * slow,
				y: from[1] + by[1] * slow,
			});
		}
	};

	return {
		busy: (clock: number) =>
			clock - lifted < SMOKED || clock - left < GONE || clock < back + BACK,
		draw: (
			pen: CanvasRenderingContext2D,
			clock: number,
			sheets: Partial<Record<Place, HTMLImageElement>>,
			night: boolean
		) => {
			const stood = stand();
			const sheet = stood && sheets[stood[0]];
			if (!(stood && sheet)) {
				return;
			}
			const [place, placed] = stood;
			const { cell } = SHEETS[place];
			const shown = shownAt(clock);
			if (shown > 0.005) {
				pen.save();
				pen.transform(...placed);
				if (shown < 0.995) {
					const tint = tints.get(sheet) ?? tintOf(sheet, cell);
					tints.set(sheet, tint);
					drawCloaked(pen, sheet, tint, cell, { clock, shown });
				} else {
					drawPose(pen, sheet, cell, clock - lifted);
				}
				pen.restore();
				drawLights(pen, stood, clock, shown * (night ? 1 : 0.8));
			}
			drawSmoke(pen, clock, night);
		},
		move: (clock: number) => {
			const stood = stand();
			puffs = puffs.filter(({ born, life }) => clock - born < life);
			if (!stood) {
				return;
			}
			const here = clock > back + BACK && clock - left > GONE;
			const quiet = clock - lifted > SMOKED;
			const scale = Math.sqrt(Math.abs(stood[1][0] * stood[1][3]));
			if (here && quiet && smokes.due(clock)) {
				lifted = clock;
				blown = false;
				leaves.hold(clock, SMOKED + 1.5);
			}
			if (here && wisp.due(clock)) {
				puff(clock, apply(stood[1], tipAt(stood, clock)), scale, false);
			}
			if (!blown && clock - lifted > BLOWN) {
				blown = true;
				breathe(clock, stood, scale);
			}
			if (here && clock - lifted > SMOKED && leaves.due(clock)) {
				left = clock;
				moves = true;
				back = clock + GONE + between(AWAY);
				smokes.hold(clock, back - clock + BACK + 2);
			}
			change(clock);
		},
	};
}
