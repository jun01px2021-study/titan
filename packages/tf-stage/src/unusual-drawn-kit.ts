// What the drawn unusual effects share: a clock, orbits, sprites painted once
// and the dark outline they all carry, so they read on light and dark. Every
// effect here is a function of time alone, so a still frame is always the same.

import { paintedCanvas } from "./canvas";
import type { UnusualEffect } from "./unusual-effects";
import { TAU } from "./unusual-paint";

/** The crown of the head, as UNUSUAL_HEAD has it. */
export const HEAD = { x: 130, y: 82 } as const;
export const INK = "#2a1d14";

export type Ctx = CanvasRenderingContext2D;
export type Point = readonly [number, number];

/** An effect drawn from the time alone: `draw` runs once behind the head and
 * once in front. `start` picks the moment a still frame shows. */
export function timed(
	draw: (ctx: Ctx, t: number, front: boolean) => void,
	start = 0
): UnusualEffect {
	let t = start;
	return {
		back: (ctx) => draw(ctx, t, false),
		front: (ctx) => draw(ctx, t, true),
		step(dt) {
			t += dt;
		},
	};
}

/** How far through a loop of `period` seconds the time is, from 0 to 1. */
export function cycle(t: number, period: number, offset = 0): number {
	const p = (t / period + offset) % 1;
	return p < 0 ? p + 1 : p;
}

/** 0 before `from`, 1 after `to`, straight between. */
export function span(p: number, from: number, to: number): number {
	return Math.min(1, Math.max(0, (p - from) / (to - from)));
}

/** A point on a flat circle round the hat; z above 0 is in front. */
export function orbit(a: number, rx: number, ry: number, cy: number) {
	const z = Math.sin(a);
	return { x: HEAD.x + Math.cos(a) * rx, y: cy + z * ry, z };
}

const art = new Map<string, HTMLCanvasElement>();

/** A sprite painted once. `paint` draws in a square from -32 to 32. */
export function sprite(
	key: string,
	paint: (ctx: Ctx) => void
): HTMLCanvasElement {
	let made = art.get(key);
	if (!made) {
		made = paintedCanvas(128, (ctx) => {
			ctx.translate(64, 64);
			ctx.scale(2, 2);
			ctx.lineJoin = "round";
			ctx.lineCap = "round";
			paint(ctx);
		});
		art.set(key, made);
	}
	return made;
}

export interface Pose {
	alpha?: number;
	rot?: number;
	sx?: number;
	sy?: number;
}

/** Draws a sprite centred on (x, y), `size` box units across. */
export function stamp(
	ctx: Ctx,
	image: HTMLCanvasElement,
	x: number,
	y: number,
	size: number,
	{ alpha = 1, rot = 0, sx = 1, sy = 1 }: Pose = {}
): void {
	if (alpha <= 0.01 || size <= 1) {
		return;
	}
	ctx.save();
	ctx.globalAlpha = Math.min(1, alpha);
	ctx.translate(x, y);
	ctx.rotate(rot);
	ctx.scale(sx, sy);
	ctx.drawImage(image, -size / 2, -size / 2, size, size);
	ctx.restore();
}

/** Fills the current path and outlines it. */
export function inked(ctx: Ctx, fill: string, width = 3.5): void {
	ctx.fillStyle = fill;
	ctx.strokeStyle = INK;
	ctx.lineWidth = width;
	ctx.stroke();
	ctx.fill();
}

export function poly(ctx: Ctx, points: readonly Point[]): void {
	ctx.beginPath();
	for (const [x, y] of points) {
		ctx.lineTo(x, y);
	}
	ctx.closePath();
}

export function shape(
	ctx: Ctx,
	points: readonly Point[],
	fill: string,
	width = 3.5
): void {
	poly(ctx, points);
	inked(ctx, fill, width);
}

export function disc(
	ctx: Ctx,
	x: number,
	y: number,
	r: number,
	fill: string,
	width = 3.5
): void {
	ctx.beginPath();
	ctx.arc(x, y, r, 0, TAU);
	inked(ctx, fill, width);
}

export function slab(
	ctx: Ctx,
	x: number,
	y: number,
	w: number,
	h: number,
	fill: string,
	radius = 3
): void {
	ctx.beginPath();
	ctx.roundRect(x, y, w, h, radius);
	inked(ctx, fill);
}

/** An open line with the dark outline round it. */
export function cord(
	ctx: Ctx,
	points: readonly Point[],
	color: string,
	width: number
): void {
	ctx.beginPath();
	for (const [x, y] of points) {
		ctx.lineTo(x, y);
	}
	ctx.strokeStyle = INK;
	ctx.lineWidth = width + 3.5;
	ctx.stroke();
	ctx.strokeStyle = color;
	ctx.lineWidth = width;
	ctx.stroke();
}

/** A spiked bang: the shape of a hit or a blast. */
export function bang(): HTMLCanvasElement {
	return sprite("bang", (ctx) => {
		const star = (r: number, fill: string) => {
			const points: Point[] = [];
			for (let i = 0; i < 18; i += 1) {
				const a = (i * TAU) / 18;
				const d = i % 2 === 0 ? r : r * 0.55;
				points.push([Math.cos(a) * d, Math.sin(a) * d]);
			}
			shape(ctx, points, fill, 3);
		};
		star(29, "#ff8a2a");
		star(18, "#ffe36b");
	});
}

/** A round puff of smoke or dust. */
export function puff(): HTMLCanvasElement {
	return sprite("puff", (ctx) => {
		disc(ctx, 0, 0, 24, "#d8d2c8", 4);
		ctx.fillStyle = "#f4f0ea";
		ctx.beginPath();
		ctx.arc(-6, -7, 12, 0, TAU);
		ctx.fill();
	});
}

/** A four-pointed glint. */
export function glint(): HTMLCanvasElement {
	return sprite("glint", (ctx) => {
		shape(
			ctx,
			[
				[0, -28],
				[6, -6],
				[28, 0],
				[6, 6],
				[0, 28],
				[-6, 6],
				[-28, 0],
				[-6, -6],
			],
			"#ffe680",
			3
		);
	});
}
