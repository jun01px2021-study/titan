/**
 * Smissmas Sleigh Run on a flat canvas: the camera, and the shapes the street
 * of sleigh-flat.ts is drawn with.
 */
import { hash, NIGHT } from "./sleigh-3d-art";

/** How far down the street is seen, in metres. */
export const SEES = 130;
export const GROUND = -13.5;
/** The camera: behind and above the sleigh. */
export const BACK = 12;
export const ABOVE = 7.4;
/** Where the horizon lies, from the top. */
const HORIZON = 0.2;
export const TINTS = [
	"#d8433b",
	"#4aa35a",
	"#e0b23f",
	"#4d79c9",
	"#a05bc0",
] as const;
const WALLS = ["#5b4238", "#4c4a5e", "#5e3f45", "#41524c"] as const;
export const WARM = "#ffc861";
export const RED = "#ff4a3d";

export type Paint = CanvasRenderingContext2D;

export interface View {
	/** The camera, in metres. */
	eye: { x: number; y: number; z: number };
	height: number;
	/** Pixels a metre takes at one metre away. */
	lens: number;
	width: number;
}

/** Where a spot of the street is on the canvas, and how big a metre is there. */
export function place(
	{ eye, height, lens, width }: View,
	x: number,
	y: number,
	z: number
) {
	const big = lens / Math.max(0.6, z - eye.z);
	return {
		big,
		x: width / 2 + (x - eye.x) * big,
		y: height * HORIZON - (y - eye.y) * big,
	};
}

/** The night over the street, its moon, stars and hills, and the snow. */
export function sky(paint: Paint, { eye, height, width }: View) {
	const line = height * HORIZON;
	const night = paint.createLinearGradient(0, 0, 0, line);
	night.addColorStop(0, NIGHT.middle);
	night.addColorStop(1, NIGHT.low);
	paint.fillStyle = night;
	paint.fillRect(0, 0, width, line + 1);
	paint.fillStyle = "#f7f0d4";
	paint.beginPath();
	paint.arc(width * 0.72, line * 0.38, height * 0.045, 0, Math.PI * 2);
	paint.fill();
	paint.fillStyle = "#ffffff";
	for (let star = 0; star < 40; star += 1) {
		paint.globalAlpha = 0.3 + hash(star, 3) * 0.6;
		paint.fillRect(hash(star, 1) * width, hash(star, 2) * line * 0.8, 2, 2);
	}
	paint.globalAlpha = 1;
	paint.fillStyle = "#26315f";
	paint.beginPath();
	paint.moveTo(0, line);
	for (let peak = 0; peak <= 12; peak += 1) {
		const x = (peak / 12) * width * 1.2 - width * 0.1 - eye.x * 2;
		paint.lineTo(x, line - hash(peak, 7) * height * 0.09 - 4);
		paint.lineTo(x + width * 0.05, line);
	}
	paint.lineTo(width, line);
	paint.fill();
	const snow = paint.createLinearGradient(0, line, 0, height);
	snow.addColorStop(0, "#3d4a86");
	snow.addColorStop(1, "#8b97cf");
	paint.fillStyle = snow;
	paint.fillRect(0, line, width, height - line);
}

/** A house from the front, with snow on its roof; `top` is the roof's edge. */
export function house(
	paint: Paint,
	view: View,
	{
		deep = 8,
		seed,
		top,
		wide,
		x,
		z,
	}: {
		deep?: number;
		seed: number;
		top: number;
		wide: number;
		x: number;
		z: number;
	}
) {
	const near = Math.max(view.eye.z + 1.2, z - deep / 2);
	const front = place(view, x, top, near);
	const back = place(view, x, top + 0.6, z + deep / 2);
	const foot = place(view, x, GROUND, near);
	const half = (wide / 2) * front.big;
	paint.fillStyle = WALLS[Math.floor(hash(seed, 5) * WALLS.length)] ?? WALLS[0];
	paint.fillRect(front.x - half, front.y, half * 2, foot.y - front.y);
	paint.fillStyle = "#dfe6ff";
	paint.beginPath();
	paint.moveTo(front.x - half * 1.06, front.y + 0.5 * front.big);
	paint.lineTo(back.x - (wide / 2) * back.big, back.y);
	paint.lineTo(back.x + (wide / 2) * back.big, back.y);
	paint.lineTo(front.x + half * 1.06, front.y + 0.5 * front.big);
	paint.fill();
	paint.fillStyle = "#ffcf6b";
	for (let pane = 0; pane < 6; pane += 1) {
		if (hash(seed, pane + 11) > 0.35) {
			paint.fillRect(
				front.x + ((pane % 3) - 1) * wide * 0.27 * front.big - 0.45 * front.big,
				front.y + (2.2 + Math.floor(pane / 3) * 3.4) * front.big,
				0.9 * front.big,
				1.3 * front.big
			);
		}
	}
}

/** An upright block between two heights. */
export function block(
	paint: Paint,
	view: View,
	{ x, z }: { x: number; z: number },
	wide: number,
	[low, high]: readonly [number, number],
	colour: string
) {
	const head = place(view, x, high, z);
	const foot = place(view, x, low, z);
	paint.fillStyle = colour;
	paint.fillRect(
		head.x - (wide / 2) * head.big,
		head.y,
		wide * head.big,
		foot.y - head.y
	);
}

/** A round spot: a light, a bubble, a coin of snow. */
export function disc(
	paint: Paint,
	view: View,
	{ x, y, z }: { x: number; y: number; z: number },
	radius: number,
	colour: string,
	alpha = 1
) {
	const at = place(view, x, y, z);
	paint.globalAlpha = alpha;
	paint.fillStyle = colour;
	paint.beginPath();
	paint.arc(at.x, at.y, radius * at.big, 0, Math.PI * 2);
	paint.fill();
	paint.globalAlpha = 1;
}
