// The Medic of Medic's Lab (living-dovecote.ts, #1836), the flower he heals
// and the beam of his medigun. The pictures are TF2's own model, drawn by
// tools/theme-art, which stacks its stills the same way.
import type { Perch } from "./living-dovecote-cast";
import { type Cell, part, type Spot, soft, stamp, swell } from "./living-parts";

type Pen = CanvasRenderingContext2D;
type Sheet = HTMLImageElement;

/** His sheet: six cells across, 2.8 pixels for one unit of the room. */
const SIZE = [320, 570] as const;
const ACROSS = 6;
const DRAWN = 2.8;
/** From his feet to the middle of a cell, in the sheet's pixels. */
const MIDDLE = [-48, -271] as const;
/** Where the muzzle is in each cell, from his feet in units of the room. */
const MUZZLES: readonly Spot[] = [
	[2, 151],
	[2, 151],
	[2, 151],
	[-7, 155],
	[-19, 141],
	[-34, 115],
	[-51, 98],
	[-60, 97],
	[-62, 103],
	[-61, 114],
	[-58, 112],
	[-58, 112],
];

/** The cells: how he stands, how he turns and takes aim, how he heals. */
const STANDS = [0, 1, 2] as const;
const TURN = [3, 4, 5, 6, 7, 8, 9] as const;
const HEALS = [10, 11] as const;
/** Seconds: for one cell of a turn, a breath, and a sway while he heals. */
const STEP = 0.1;
const BREATH = 1.3;
const SWAY = 1.1;
const TURNING = TURN.length * STEP;

/** Seconds from the first move until he stands again. */
export const HEALING = 7.6;

/** The two cells he is between, and how far on he is to the second. */
type Moment = readonly [now: number, next: number, gone: number];

const slowly = (cells: readonly number[], age: number, each: number) => {
	const at = Math.floor(age / each);
	const now = cells[at % cells.length] ?? 0;
	const next = cells[(at + 1) % cells.length] ?? 0;
	return [now, next, soft((age / each) % 1)] as Moment;
};

const momentAt = (age: number, clock: number): Moment => {
	if (age < 0 || age >= HEALING) {
		return slowly(STANDS, clock, BREATH);
	}
	const left = HEALING - age;
	const turned = Math.min(age, left);
	if (turned < TURNING) {
		const cell = TURN[Math.floor(turned / STEP)] ?? 0;
		return [cell, cell, 0];
	}
	return slowly(HEALS, age - TURNING, SWAY);
};

/** How strong the beam is, and how well the flower, `age` seconds on. */
export const beamAt = (age: number) =>
	swell(age - TURNING - 0.1, HEALING - 2 * TURNING - 0.3, 0.25, 0.4);
export const healedAt = (age: number) => soft((age - TURNING - 0.5) / 3.8);

/** A soft shadow on the floor under `wide` pixels to each side. */
export function drawShadow(pen: Pen, [x, y]: Spot, wide: number) {
	pen.save();
	pen.translate(x, y);
	pen.scale(1, 0.22);
	const dark = pen.createRadialGradient(0, 0, 0, 0, 0, wide);
	dark.addColorStop(0, "rgb(26 15 10 / 0.6)");
	dark.addColorStop(1, "transparent");
	pen.fillStyle = dark;
	pen.fillRect(-wide, -wide, wide * 2, wide * 2);
	pen.restore();
}

/** The Medic; what he stands behind hides him below `cut`. */
export function medicOf(feet: Perch, cut?: number) {
	const [x, y, unit] = feet;
	const scale = unit / DRAWN;
	const cell = (number: number): Cell => [
		(number % ACROSS) * SIZE[0],
		Math.floor(number / ACROSS) * SIZE[1],
		...SIZE,
	];
	return {
		draw: (pen: Pen, sheet: Sheet, age: number, clock: number) => {
			const [now, next, gone] = momentAt(age, clock);
			const at = {
				wide: SIZE[0] * scale,
				x: x + MIDDLE[0] * scale,
				y: y + MIDDLE[1] * scale,
			};
			pen.save();
			if (cut === undefined) {
				drawShadow(pen, [x, y - 3 * unit], 46 * unit);
			} else {
				pen.beginPath();
				pen.rect(0, 0, x * 3, cut);
				pen.clip();
			}
			stamp(pen, sheet, cell(now), at);
			if (now !== next) {
				stamp(pen, sheet, cell(next), { ...at, alpha: gone });
			}
			pen.restore();
		},
		muzzle: (age: number, clock: number): Spot => {
			const [now, next, gone] = momentAt(age, clock);
			const from = MUZZLES[now] ?? [0, 0];
			const to = MUZZLES[next] ?? from;
			return [
				x + (from[0] + (to[0] - from[0]) * gone) * unit,
				y - (from[1] + (to[1] - from[1]) * gone) * unit,
			];
		},
	};
}

/** The flower's sheet: from wilted to well, 4.25 pixels for one unit. */
const STAGES = 12;
const POT = [200, 290] as const;
const POT_DRAWN = 4.25;
/** Where its pot stands, from the middle of a cell. */
const FOOT = [-37, 133] as const;
/** Where its head is from the pot's foot, in units, from wilted to well. */
const HEADS: readonly Spot[] = [
	[20.4, 27.2],
	[20.9, 32.6],
	[19.5, 38.4],
	[16.2, 43.6],
	[11.2, 47.7],
	[5.1, 50.1],
	[1.8, 50.6],
];

const headAt = ([x, y, unit]: Perch, life: number): Spot => {
	const at = part(life) * (HEADS.length - 1);
	const now = HEADS[Math.floor(at)] ?? [0, 0];
	const next = HEADS[Math.ceil(at)] ?? now;
	const gone = at % 1;
	return [
		x + (now[0] + (next[0] - now[0]) * gone) * unit,
		y - (now[1] + (next[1] - now[1]) * gone) * unit,
	];
};

/** The flower at `life` from 0 to 1, between two of its pictures. */
export function drawFlower(
	pen: Pen,
	sheet: Sheet,
	[x, y, unit]: Perch,
	life: number
) {
	const scale = unit / POT_DRAWN;
	const at = part(life) * (STAGES - 1);
	const stage = Math.min(STAGES - 2, Math.floor(at));
	drawShadow(pen, [x, y], 17 * unit);
	for (const [number, alpha] of [
		[stage, at - stage < 0.98 ? 1 : 0],
		[stage + 1, at - stage],
	] as const) {
		stamp(pen, sheet, [number * POT[0], 0, ...POT], {
			alpha,
			wide: POT[0] * scale,
			x: x - FOOT[0] * scale,
			y: y - FOOT[1] * scale,
		});
	}
}

const PLUSES = 6;
/** The small plus signs that rise from who is healed. */
const drawPluses = (pen: Pen, [x, y, unit]: Perch, clock: number) => {
	const power = pen.globalAlpha;
	pen.fillStyle = "#d9eeff";
	for (let i = 0; i < PLUSES; i += 1) {
		const gone = (clock / 1.7 + i / PLUSES) % 1;
		const size = (2.6 + (i % 3)) * unit;
		const left = x + Math.sin(i * 2.4) * 17 * unit;
		const top = y - (16 + 46 * gone) * unit;
		pen.globalAlpha = power * Math.sin(gone * Math.PI);
		pen.fillRect(left - size / 2, top - size / 6, size, size / 3);
		pen.fillRect(left - size / 6, top - size / 2, size / 3, size);
	}
	pen.globalAlpha = power;
};

/** Widths in units, and colours, of the beam from its edge to its middle. */
const STRANDS = [
	[17, "rgb(63 143 232 / 0.16)"],
	[11, "rgb(63 143 232 / 0.26)"],
	[6, "rgb(143 203 255 / 0.55)"],
	[2.2, "rgb(238 248 255 / 0.9)"],
] as const;

/** The healing beam: from the muzzle, in a bow, into the flower's head. */
export function drawBeam(
	pen: Pen,
	muzzle: Spot,
	pot: Perch,
	{ clock, life, power }: { clock: number; life: number; power: number }
) {
	if (power < 0.01) {
		return;
	}
	const [, , unit] = pot;
	const swing = Math.sin(clock * 2.3) * 3;
	pen.save();
	pen.globalAlpha = part(power);
	pen.lineCap = "round";
	pen.beginPath();
	pen.moveTo(...muzzle);
	pen.quadraticCurveTo(
		muzzle[0] - (26 + swing) * unit,
		muzzle[1] - (2 + swing) * unit,
		...headAt(pot, life)
	);
	for (const [wide, colour] of STRANDS) {
		pen.lineWidth = wide * unit;
		pen.strokeStyle = colour;
		pen.stroke();
	}
	// Brighter drops run down the beam to the flower.
	pen.setLineDash([3 * unit, 13 * unit]);
	pen.lineDashOffset = -clock * 46 * unit;
	pen.lineWidth = 4 * unit;
	pen.stroke();
	pen.setLineDash([]);
	drawPluses(pen, pot, clock);
	pen.restore();
}
