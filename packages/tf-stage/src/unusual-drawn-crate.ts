// A showpiece: a crate being unboxed over and over for something nobody wanted.

import {
	type Ctx,
	cord,
	cycle,
	disc,
	glint,
	HEAD,
	INK,
	inked,
	orbit,
	shape,
	slab,
	span,
	sprite,
	stamp,
	timed,
} from "./unusual-drawn-kit";
import type { UnusualEffect } from "./unusual-effects";
import { blob, drawBlob, TAU } from "./unusual-paint";

function crateArt(): HTMLCanvasElement {
	return sprite("crate", (ctx) => {
		slab(ctx, -28, -13, 56, 38, "#a86b32", 3);
		for (const x of [-27, 19]) {
			slab(ctx, x, -13, 8, 38, "#7a4a22", 1);
		}
		cord(
			ctx,
			[
				[-17, -8],
				[17, 20],
			],
			"#7a4a22",
			5
		);
		disc(ctx, 0, 6, 11, "#f3e7cd", 3);
		cord(
			ctx,
			[
				[0, -1],
				[0, 13],
			],
			"#4a3524",
			3
		);
		cord(
			ctx,
			[
				[-7, 6],
				[7, 6],
			],
			"#4a3524",
			3
		);
	});
}

function lidArt(): HTMLCanvasElement {
	return sprite("crate-lid", (ctx) => {
		slab(ctx, -30, -7, 60, 14, "#c2823f", 3);
		for (const x of [-22, 16]) {
			slab(ctx, x, -7, 7, 14, "#8d959e", 1);
		}
	});
}

function keyArt(): HTMLCanvasElement {
	// Points right.
	return sprite("key", (ctx) => {
		cord(
			ctx,
			[
				[-8, 0],
				[27, 0],
			],
			"#f2c53d",
			7
		);
		cord(
			ctx,
			[
				[17, 2],
				[17, 12],
			],
			"#f2c53d",
			6
		);
		cord(
			ctx,
			[
				[26, 2],
				[26, 10],
			],
			"#f2c53d",
			6
		);
		disc(ctx, -17, 0, 13, "#f2c53d", 4);
		disc(ctx, -17, 0, 5, "#8a6416", 3);
	});
}

function prizeArt(kind: number): HTMLCanvasElement {
	return sprite(`prize-${kind}`, (ctx) => {
		if (kind === 0) {
			// One sock.
			shape(
				ctx,
				[
					[-10, -28],
					[12, -28],
					[12, 6],
					[4, 22],
					[-16, 28],
					[-25, 18],
					[-20, 9],
					[-10, 5],
				],
				"#f3e7cd",
				4
			);
			slab(ctx, -10, -28, 22, 7, "#c23b32", 1);
			slab(ctx, -10, -16, 22, 5, "#c23b32", 1);
		} else if (kind === 1) {
			// A rubber duck.
			ctx.beginPath();
			ctx.ellipse(-2, 9, 25, 17, 0, 0, TAU);
			inked(ctx, "#ffd21f", 4);
			disc(ctx, 9, -11, 14, "#ffd21f", 4);
			shape(
				ctx,
				[
					[20, -13],
					[32, -8],
					[20, -4],
				],
				"#f0802a",
				3
			);
			disc(ctx, 12, -15, 2.5, INK, 1);
		} else {
			// A fish.
			shape(
				ctx,
				[
					[-14, 0],
					[-30, -16],
					[-27, 0],
					[-30, 16],
				],
				"#4f8fa8",
				4
			);
			ctx.beginPath();
			ctx.ellipse(5, 0, 23, 14, 0, 0, TAU);
			inked(ctx, "#79b9cc", 4);
			disc(ctx, 17, -3, 4.5, "#ffffff", 2.5);
			disc(ctx, 18, -3, 1.5, INK, 1);
		}
	});
}

function rays(ctx: Ctx, x: number, y: number, t: number, alpha: number) {
	ctx.save();
	ctx.globalAlpha = alpha;
	ctx.translate(x, y);
	ctx.rotate(t * 0.9);
	ctx.fillStyle = "rgba(255,196,40,0.75)";
	for (let k = 0; k < 10; k += 1) {
		const a = (k * TAU) / 10;
		ctx.beginPath();
		ctx.moveTo(0, 0);
		ctx.arc(0, 0, k % 2 === 0 ? 76 : 56, a - 0.13, a + 0.13);
		ctx.fill();
	}
	ctx.restore();
}

/** Unboxing Loop: a key flies in, the crate over the hat shakes, the lid goes,
 * the light comes out and so does a sock, a duck or a fish. */
export function unboxingLoop(): UnusualEffect {
	const crate = crateArt();
	const lid = lidArt();
	const key = keyArt();
	const prizes = [prizeArt(0), prizeArt(1), prizeArt(2)];
	const spark = glint();
	const glow = blob(
		"rgba(255,244,170,1)",
		"rgba(255,190,40,0.55)",
		"rgba(255,150,0,0)"
	);
	return timed((ctx, t, front) => {
		const p = cycle(t, 5);
		const open = span(p, 0.4, 0.46) - span(p, 0.9, 0.97);
		const shaking = span(p, 0.24, 0.4) * (p < 0.4 ? 1 : 0);
		const x = HEAD.x + Math.sin(t * 46) * shaking * 5;
		const y = 58 + Math.sin(t * 2.2) * 3;
		if (!front && open > 0) {
			rays(ctx, x, y - 10, t, open);
			drawBlob(ctx, glow, x, y - 14, 62, open);
			ctx.globalAlpha = 1;
		}
		// Glints circle all the time, gold keys' worth of hope.
		for (let k = 0; k < 4; k += 1) {
			const s = orbit(t * 1.8 + (k * TAU) / 4, 96, 24, HEAD.y - 8);
			if (s.z > 0 === front) {
				stamp(ctx, spark, s.x, s.y, 18 + Math.sin(t * 5 + k * 2) * 7);
			}
		}
		if (!front) {
			return;
		}
		stamp(ctx, crate, x, y, 80, { rot: Math.sin(t * 38) * shaking * 0.12 });
		const toss = span(p, 0.4, 0.6);
		const rest = span(p, 0.9, 1);
		const lift = toss * (1 - rest);
		stamp(
			ctx,
			lid,
			x + lift * 76,
			y - 19 - Math.sin(lift * Math.PI * 0.5) * 24,
			80,
			{
				rot: lift * (TAU + 0.5),
			}
		);
		if (p < 0.3) {
			const fly = span(p, 0, 0.18);
			const turn = span(p, 0.18, 0.28);
			stamp(
				ctx,
				key,
				x - 126 + fly * 91,
				y + 8 - Math.sin(fly * Math.PI) * 30,
				56,
				{
					alpha: span(p, 0, 0.04) * (1 - span(p, 0.27, 0.3)),
					sy: Math.cos(turn * TAU),
				}
			);
		}
		const out = span(p, 0.43, 0.6);
		if (out > 0 && p < 0.94) {
			const prize = prizes[Math.floor(t / 5) % 3] ?? spark;
			const fall = span(p, 0.78, 0.94);
			const big = out + Math.sin(out * Math.PI) * 0.35;
			stamp(
				ctx,
				prize,
				x - fall * 80,
				y - out * 24 + fall * fall * 120,
				54 * big,
				{
					alpha: 1 - span(fall, 0.7, 1),
					rot: Math.sin(t * 4) * 0.2 - fall * 5,
				}
			);
		}
	}, 3.2);
}
