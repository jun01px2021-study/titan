// The line of Gray Mann's Factory (living-factory.ts, #1836): the belt, the
// robots on it, and the tools that hang from the rail. Heights and lengths are
// in units of the map; a view says how many pixels one is. The pictures are
// drawn by tools/theme-art, which stacks its stills the same way.
import {
	type Cell,
	DOT,
	dotOf,
	part,
	type Spot,
	soft,
	stamp,
} from "./living-parts";

type Pen = CanvasRenderingContext2D;
type Sheet = HTMLImageElement;

export interface FactoryView {
	/** Where the belt runs, and where the first robot stops on it. */
	belt: number;
	first: number;
	/** Where sparks fly up from the melting pot. */
	pot: Spot;
	/** From one stop to the next. */
	step: number;
	tall: number;
	/** Pixels for one unit of the map on the belt. */
	unit: number;
	wide: number;
}

/** Pixels of the sheets for one unit of the map. */
const DRAWN = 3.1;
/** The robots: two kinds, each as legs, with a chest, with arms, whole, with
 * the head halfway to the viewer and all the way, and chest and head alone. */
const BOT_WIDE = 230;
const BOT_TALL = 300;
const BOT_FOOT = 286;
const TOOL_WIDE = 200;
const TOOL_TALL = 340;
const SLATS_WIDE = 320;
const SLATS_TALL = 72;
export const CHEST = 6;
export const HEAD = 7;

/** How high the rail is over the belt, and the shoulder of an arm. */
const RAIL = 154;
const SHOULDER = 129;
/** The two halves of an arm, from joint to joint and to the torch. */
const UPPER = 48.4;
const LOWER = 51.6;
/** From the middle of the press to its lower side, and of the chain to the
 * end of the hook. */
const PRESS_LOW = 46;
const HOOK_LOW = 52;
const TOOLS = { chain: 5, cylinder: 1, lower: 3, press: 0, shoe: 4, upper: 2 };

const toolCell = (name: keyof typeof TOOLS): Cell => [
	TOOLS[name] * TOOL_WIDE,
	0,
	TOOL_WIDE,
	TOOL_TALL,
];

/** A soft dark patch, flat on the belt. */
function shadeOf() {
	const dot = document.createElement("canvas");
	dot.width = DOT[2];
	dot.height = DOT[3];
	const ink = dot.getContext("2d");
	if (ink) {
		const dark = ink.createRadialGradient(16, 16, 0, 16, 16, 16);
		dark.addColorStop(0, "rgb(0 0 0 / 0.7)");
		dark.addColorStop(1, "transparent");
		ink.fillStyle = dark;
		ink.fillRect(...DOT);
	}
	return dot;
}

/** Draws the parts of the line; `at` is always a place on the belt. */
export function lineOf({ belt, unit, wide }: FactoryView) {
	const shade = shadeOf();
	const flash = dotOf("#a9dcff");
	const eye = dotOf("#58c8ff");
	const scale = unit / DRAWN;
	const high = (units: number) => belt - units * unit;

	const tool = (
		pen: Pen,
		sheet: Sheet,
		name: keyof typeof TOOLS,
		at: { turn?: number; x: number; y: number }
	) => stamp(pen, sheet, toolCell(name), { ...at, wide: TOOL_WIDE * scale });

	/** Only what hangs below the rail shows. */
	const hung = (pen: Pen, draw: () => void) => {
		pen.save();
		pen.beginPath();
		pen.rect(-9, high(RAIL), wide + 18, RAIL * unit);
		pen.clip();
		draw();
		pen.restore();
	};
	const shoe = (pen: Pen, sheet: Sheet, x: number) =>
		tool(pen, sheet, "shoe", { x, y: high(RAIL - 23) });

	return {
		/** Two halves of an arm that reach for a place, the elbow outwards. */
		arm: (pen: Pen, sheet: Sheet, x: number, [toX, up]: Spot) => {
			const top = high(SHOULDER);
			const across = (toX - x) / unit;
			const down = SHOULDER - up;
			const far = Math.min(Math.hypot(across, down), UPPER + LOWER - 0.5);
			const way = Math.atan2(across, down);
			const bend = Math.acos(
				(UPPER ** 2 + far ** 2 - LOWER ** 2) / (2 * UPPER * far)
			);
			const one = way - Math.sign(across || 1) * bend;
			const elbow: Spot = [
				x + Math.sin(one) * UPPER * unit,
				top + Math.cos(one) * UPPER * unit,
			];
			const tip: Spot = [
				x + Math.sin(way) * far * unit,
				top + Math.cos(way) * far * unit,
			];
			const two = Math.atan2(tip[0] - elbow[0], tip[1] - elbow[1]);
			tool(pen, sheet, "lower", {
				turn: -two,
				x: (elbow[0] + tip[0]) / 2,
				y: (elbow[1] + tip[1]) / 2,
			});
			tool(pen, sheet, "upper", {
				turn: -one,
				x: (x + elbow[0]) / 2,
				y: (top + elbow[1]) / 2,
			});
			shoe(pen, sheet, x);
		},
		/** The slats, moved along by so many pixels. */
		belt: (pen: Pen, sheet: Sheet, gone: number) => {
			const across = SLATS_WIDE * scale;
			const tall = SLATS_TALL * scale;
			for (let x = (gone % across) - across; x < wide + 9; x += across) {
				// Half a pixel more, or a line shows between two of them.
				pen.drawImage(sheet, x, belt - tall / 2, across + 0.5, tall);
			}
		},
		bot: (
			pen: Pen,
			sheet: Sheet,
			at: { alpha?: number; cell: number; kind: number; up?: number; x: number }
		) =>
			stamp(
				pen,
				sheet,
				[at.cell * BOT_WIDE, at.kind * BOT_TALL, BOT_WIDE, BOT_TALL],
				{
					alpha: at.alpha,
					wide: BOT_WIDE * scale,
					x: at.x,
					y: high(at.up ?? 0) - (BOT_FOOT - BOT_TALL / 2) * scale,
				}
			),
		/** The eyes alone, for the three cells with a head that can turn. */
		eyes: (
			pen: Pen,
			sheet: Sheet,
			at: { alpha: number; kind: number; turn: number; x: number }
		) => {
			const y = high(0) - (BOT_FOOT - BOT_TALL / 2) * scale;
			pen.globalCompositeOperation = "lighter";
			stamp(
				pen,
				sheet,
				[at.turn * BOT_WIDE, at.kind * BOT_TALL, BOT_WIDE, BOT_TALL],
				{ alpha: at.alpha, wide: BOT_WIDE * scale, x: at.x, y }
			);
			stamp(pen, eye, DOT, {
				alpha: at.alpha * 0.24,
				wide: 50 * unit,
				x: at.x,
				y: high(80),
			});
			pen.globalCompositeOperation = "source-over";
		},
		/** The hook, its end so many units over the belt. */
		hook: (pen: Pen, sheet: Sheet, x: number, up: number) => {
			hung(pen, () => tool(pen, sheet, "chain", { x, y: high(up + HOOK_LOW) }));
			shoe(pen, sheet, x);
		},
		/** The press, its lower side so many units over the belt. */
		press: (pen: Pen, sheet: Sheet, x: number, up: number) =>
			hung(pen, () => {
				tool(pen, sheet, "press", { x, y: high(up + PRESS_LOW) });
				tool(pen, sheet, "cylinder", { x, y: high(RAIL - 10) });
			}),
		shade: (pen: Pen, x: number) =>
			stamp(pen, shade, DOT, {
				flat: 6,
				wide: 13 * unit,
				x,
				y: belt + unit,
			}),
		/** The hard blue light of a torch. */
		weld: (pen: Pen, [x, up]: Spot, power: number) => {
			const alpha = power * (0.55 + 0.45 * Math.random());
			pen.globalCompositeOperation = "lighter";
			for (const [size, share] of [
				[16, 1],
				[70, 0.55],
			] as const) {
				stamp(pen, flash, DOT, {
					alpha: alpha * share,
					wide: size * unit,
					x,
					y: high(up),
				});
			}
			pen.globalCompositeOperation = "source-over";
		},
	};
}

/** From 0 to 1 and back: there at `rise`, back from `leave` on. */
export const there = (age: number, rise: number, leave: number, fall = rise) =>
	soft(age / rise) * (1 - soft((age - leave) / fall));

/** From one place to another. */
export const mixed = (from: number, to: number, much: number) =>
	from + (to - from) * part(much);
