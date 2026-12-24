// A showpiece: a payload run all the way round the hat.

import {
	bang,
	type Ctx,
	cord,
	cycle,
	disc,
	HEAD,
	INK,
	inked,
	orbit,
	puff,
	shape,
	slab,
	span,
	sprite,
	stamp,
	timed,
} from "./unusual-drawn-kit";
import type { UnusualEffect } from "./unusual-effects";
import { TAU } from "./unusual-paint";

const TRACK = { rx: 94, ry: 30, y: HEAD.y + 2 } as const;
/** Where the line starts and ends: the front, a little to the right. */
const FINISH = 1.05;
const LAP = 6;

function trackHalf(ctx: Ctx, front: boolean, done: number) {
	for (let k = 0; k < 28; k += 1) {
		const a = (k * TAU) / 28;
		if (Math.sin(a) > 0 !== front) {
			continue;
		}
		const inner = orbit(a, TRACK.rx - 9, TRACK.ry - 5, TRACK.y);
		const outer = orbit(a, TRACK.rx + 9, TRACK.ry + 5, TRACK.y);
		cord(
			ctx,
			[
				[inner.x, inner.y],
				[outer.x, outer.y],
			],
			"#8a5a2e",
			3.5
		);
	}
	for (const d of [-5, 5]) {
		for (let k = 0; k < 40; k += 1) {
			const a = (k * TAU) / 40;
			if (Math.sin(a + 0.08) > 0 !== front) {
				continue;
			}
			const from = orbit(a, TRACK.rx + d, TRACK.ry + d * 0.55, TRACK.y);
			const to = orbit(
				a + TAU / 40,
				TRACK.rx + d,
				TRACK.ry + d * 0.55,
				TRACK.y
			);
			// The rail behind the cart turns the pushing team's blue.
			const taken = cycle(a - FINISH, TAU) < done;
			cord(
				ctx,
				[
					[from.x, from.y],
					[to.x, to.y],
				],
				taken ? "#5fc0ff" : "#c3c9cf",
				2.5
			);
		}
	}
}

function cartArt(lamp: string): HTMLCanvasElement {
	return sprite(`cart-${lamp}`, (ctx) => {
		ctx.beginPath();
		ctx.ellipse(0, -6, 20, 16, 0, 0, TAU);
		inked(ctx, "#4a4f57", 4);
		shape(
			ctx,
			[
				[14, -15],
				[27, -10],
				[27, -2],
				[14, 3],
			],
			"#c23b32",
			3
		);
		shape(
			ctx,
			[
				[-13, -19],
				[-26, -27],
				[-23, -9],
				[-18, -5],
			],
			"#8d959e",
			3
		);
		slab(ctx, -5, -23, 9, 34, "#e0b23c", 2);
		disc(ctx, -1, -24, 5.5, lamp, 3);
		slab(ctx, -28, 7, 56, 11, "#8a5a2e", 3);
		for (const x of [-17, 17]) {
			disc(ctx, x, 20, 9, "#8d959e", 4);
			disc(ctx, x, 20, 2.5, INK, 1);
		}
	});
}

function pusherArt(stride: number): HTMLCanvasElement {
	// A tiny Scout leaning into it, facing right.
	return sprite(`pusher-${stride}`, (ctx) => {
		const s = stride === 0 ? 1 : -1;
		cord(
			ctx,
			[
				[-6, 6],
				[-10 - s * 8, 18],
				[-13 - s * 8, 29],
			],
			"#8a7a5c",
			7
		);
		cord(
			ctx,
			[
				[-6, 6],
				[-6 + s * 9, 17],
				[-5 + s * 7, 29],
			],
			"#a8957a",
			7
		);
		cord(
			ctx,
			[
				[-7, 7],
				[3, -9],
			],
			"#3c78b0",
			14
		);
		cord(
			ctx,
			[
				[2, -7],
				[15, -3],
				[26, -7],
			],
			"#e8ae86",
			5
		);
		disc(ctx, 7, -18, 10, "#e8ae86", 3.5);
		shape(
			ctx,
			[
				[-3, -21],
				[1, -30],
				[13, -30],
				[18, -21],
			],
			"#3c78b0",
			3
		);
		disc(ctx, 11, -17, 1.5, INK, 1);
	});
}

function helmetArt(): HTMLCanvasElement {
	return sprite("flying-helmet", (ctx) => {
		ctx.beginPath();
		ctx.arc(0, 8, 22, Math.PI, 0);
		inked(ctx, "#5f7f4f", 5);
		slab(ctx, -27, 6, 54, 9, "#4d6940", 4);
	});
}

/** Payload Lap: a bomb cart pushed round a little track that circles the hat,
 * a tiny Scout behind it, lighting the rail until it reaches the line and goes
 * off. */
export function payloadLap(): UnusualEffect {
	const carts = [cartArt("#2f6f99"), cartArt("#8fe0ff")];
	const pushers = [pusherArt(0), pusherArt(1)];
	const star = bang();
	const smoke = puff();
	const helmet = helmetArt();
	return timed((ctx, t, front) => {
		const p = cycle(t, LAP);
		const done = span(p, 0, 0.76) * TAU;
		trackHalf(ctx, front, done);
		// The finish post.
		const end = orbit(FINISH, TRACK.rx + 4, TRACK.ry + 3, TRACK.y);
		if (front) {
			cord(
				ctx,
				[
					[end.x, end.y],
					[end.x, end.y - 34],
				],
				"#f3e7cd",
				4
			);
			shape(
				ctx,
				[
					[end.x, end.y - 36],
					[end.x + 22, end.y - 28],
					[end.x, end.y - 20],
				],
				"#e4463a",
				3
			);
		}
		if (p < 0.76) {
			const a = FINISH + done;
			const at = orbit(a, TRACK.rx, TRACK.ry, TRACK.y);
			const face = at.z > 0 ? -1 : 1;
			const scale = 1 + at.z * 0.14;
			const behind = orbit(a - 0.55, TRACK.rx, TRACK.ry, TRACK.y);
			const pusher = pushers[Math.floor(t * 7) % 2] ?? smoke;
			if (behind.z > 0 === front) {
				stamp(ctx, pusher, behind.x, behind.y - 21, 64 * scale, { sx: face });
			}
			if (at.z > 0 === front) {
				const cart = carts[Math.floor(t * 3) % 2] ?? smoke;
				stamp(ctx, cart, at.x, at.y - 22, 80 * scale, {
					alpha: span(p, 0, 0.04),
					rot: Math.sin(t * 17) * 0.03,
					sx: face,
				});
			}
			return;
		}
		if (!front) {
			return;
		}
		const boom = span(p, 0.76, 0.98);
		for (let k = 0; k < 7; k += 1) {
			const a = (k * TAU) / 7;
			stamp(
				ctx,
				smoke,
				end.x - 10 + Math.cos(a) * boom * 66,
				end.y - 26 + Math.sin(a) * boom * 48 - boom * 16,
				26 + boom * 26,
				{
					alpha: 1 - span(boom, 0.4, 1),
				}
			);
		}
		stamp(ctx, star, end.x - 10, end.y - 28, 50 + span(boom, 0, 0.5) * 90, {
			alpha: 1 - span(boom, 0.3, 0.65),
			rot: boom * 2,
		});
		// The Scout's hat comes down last.
		stamp(
			ctx,
			helmet,
			end.x - 10 - boom * 120,
			end.y - 30 - Math.sin(boom * Math.PI) * 80 + boom * boom * 40,
			34,
			{
				alpha: 1 - span(boom, 0.85, 1),
				rot: -boom * 12,
			}
		);
	}, 2.1);
}
