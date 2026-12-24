// Drawn unusuals with a second thing going on: a snow cloud with icicles,
// control points that get taken, arrows that stick, ghosts in a line and a
// tower of hats that never lasts.

import {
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
import { seededBetween, TAU } from "./unusual-paint";

function cloudArt(): HTMLCanvasElement {
	return sprite("storm-cloud", (ctx) => {
		const lumps = [
			[-18, 0, 12],
			[-5, -8, 16],
			[13, -4, 14],
			[21, 3, 10],
			[0, 4, 14],
		] as const;
		// Outlines first, then every fill, so the lumps merge into one cloud.
		for (const [x, y, r] of lumps) {
			disc(ctx, x, y, r, "#7f95ad", 5);
		}
		for (const [x, y, r] of lumps) {
			ctx.fillStyle = "#7f95ad";
			ctx.beginPath();
			ctx.arc(x, y, r - 0.5, 0, TAU);
			ctx.fill();
			ctx.fillStyle = "#c9d8e6";
			ctx.beginPath();
			ctx.arc(x - 2, y - 3, r * 0.65, 0, TAU);
			ctx.fill();
		}
		// A frown, so it is a storm with an opinion.
		cord(
			ctx,
			[
				[-13, -3],
				[-5, 1],
			],
			INK,
			1
		);
		cord(
			ctx,
			[
				[13, -3],
				[5, 1],
			],
			INK,
			1
		);
		cord(
			ctx,
			[
				[-5, 11],
				[0, 8],
				[5, 11],
			],
			INK,
			1
		);
	});
}

function flakeArt(): HTMLCanvasElement {
	return sprite("flake", (ctx) => {
		const arms = () => {
			for (let k = 0; k < 6; k += 1) {
				const a = (k * TAU) / 6;
				ctx.moveTo(0, 0);
				ctx.lineTo(Math.cos(a) * 25, Math.sin(a) * 25);
			}
		};
		ctx.beginPath();
		arms();
		ctx.strokeStyle = "#35678f";
		ctx.lineWidth = 13;
		ctx.stroke();
		ctx.strokeStyle = "#ffffff";
		ctx.lineWidth = 6;
		ctx.stroke();
	});
}

/** Blizzardy Storm: a cross little cloud over the hat, hung with icicles,
 * throwing snow sideways in gusts. */
export function blizzardyStorm(seed: number): UnusualEffect {
	const between = seededBetween(seed);
	const cloud = cloudArt();
	const flake = flakeArt();
	const flakes = Array.from({ length: 22 }, (_, i) => ({
		front: i % 3 === 0,
		offset: i / 22,
		period: between(1.5, 2.3),
		size: between(17, 27),
		x: between(-70, 70),
	}));
	return timed((ctx, t, front) => {
		const drift = Math.sin(t * 0.9) * 8;
		const gust = 34 + Math.sin(t * 1.4) * 30;
		for (const f of flakes) {
			if (f.front !== front) {
				continue;
			}
			const p = cycle(t, f.period, f.offset);
			const x = HEAD.x + drift + f.x + gust * p * p * 1.5;
			// Snow in front stays off the face.
			const fall = front ? 52 : 160;
			stamp(ctx, flake, x, 66 + p * fall, f.size, {
				alpha: 1 - span(p, 0.75, 1),
				rot: t * 2 + f.x,
			});
		}
		if (front) {
			return;
		}
		for (let k = 0; k < 5; k += 1) {
			const x = HEAD.x + drift - 52 + k * 26;
			const long = 16 + ((k * 7) % 3) * 8 + Math.sin(t + k) * 3;
			shape(
				ctx,
				[
					[x - 8, 70],
					[x + 8, 70],
					[x, 82 + long],
				],
				"#d3f1ff",
				3
			);
		}
		stamp(ctx, cloud, HEAD.x + drift, 51 + Math.sin(t * 2.3) * 3, 134);
	}, 0.7);
}

const RED = "#c23b32";
const BLUE = "#3c78b0";

const LETTERS: Record<string, readonly (readonly [number, number])[][]> = {
	A: [
		[
			[-10, 13],
			[0, -13],
			[10, 13],
		],
		[
			[-6, 4],
			[6, 4],
		],
	],
	B: [
		[
			[-8, -12],
			[-8, 12],
			[5, 12],
			[10, 6],
			[5, 0],
			[-8, 0],
		],
		[
			[-8, -12],
			[4, -12],
			[9, -6],
			[4, 0],
		],
	],
	C: [
		[
			[9, -9],
			[3, -13],
			[-5, -11],
			[-9, 0],
			[-5, 11],
			[3, 13],
			[9, 9],
		],
	],
};

function badge(
	ctx: Ctx,
	letter: string,
	owner: string,
	taker: string,
	p: number
) {
	disc(ctx, 0, 0, 27, "#f3e7cd", 4);
	disc(ctx, 0, 0, 21, owner, 2);
	if (p > 0) {
		ctx.beginPath();
		ctx.moveTo(0, 0);
		ctx.arc(0, 0, 21, -Math.PI / 2, -Math.PI / 2 + p * TAU);
		ctx.closePath();
		ctx.fillStyle = taker;
		ctx.fill();
	}
	for (const stroke of LETTERS[letter] ?? []) {
		cord(ctx, stroke, "#fff8ea", 4.5);
	}
}

/** Contested Points: A, B and C going round, each changing hands as a clock
 * wipe in the other team's colour. */
export function contestedPoints(): UnusualEffect {
	return timed((ctx, t, front) => {
		["A", "B", "C"].forEach((letter, k) => {
			const a = t * 0.9 + (k * TAU) / 3;
			const p = orbit(a, 92, 24, HEAD.y - 24);
			if (p.z > 0 !== front) {
				return;
			}
			const turns = t / 2.6 + k / 3;
			const even = Math.floor(turns) % 2 === 0;
			const take = span(turns % 1, 0.15, 0.85);
			ctx.save();
			ctx.lineCap = "round";
			ctx.lineJoin = "round";
			ctx.translate(p.x, p.y);
			const scale = 1.08 + p.z * 0.14;
			ctx.scale(scale, scale);
			badge(ctx, letter, even ? RED : BLUE, even ? BLUE : RED, take);
			ctx.restore();
		});
	}, 1.2);
}

function arrowArt(): HTMLCanvasElement {
	// Points right; the tip is at the right edge.
	return sprite("arrow", (ctx) => {
		cord(
			ctx,
			[
				[-24, 0],
				[18, 0],
			],
			"#b9783a",
			4.5
		);
		shape(
			ctx,
			[
				[31, 0],
				[15, -9],
				[18, 0],
				[15, 9],
			],
			"#c9d0d6",
			3
		);
		for (const side of [-1, 1]) {
			shape(
				ctx,
				[
					[-31, side * 13],
					[-16, side * 13],
					[-7, 0],
					[-23, 0],
				],
				"#e4463a",
				3
			);
		}
	});
}

/** Arrow Practice: arrows thudding in all round the hat, quivering, then
 * dropping off to make room. */
export function arrowPractice(): UnusualEffect {
	const arrow = arrowArt();
	const dust = puff();
	// Where each tip lands and which way it was flying.
	const marks = [
		[76, 76, 0.55],
		[186, 72, 2.6],
		[112, 58, 1.2],
		[62, 118, 0.1],
		[160, 58, 1.95],
		[198, 116, 3.05],
	] as const;
	return timed((ctx, t, front) => {
		if (front) {
			return;
		}
		marks.forEach(([x, y, aim], k) => {
			const p = cycle(t, 4.2, (k * 5) / 6);
			const flight = 1 - span(p, 0, 0.07);
			const drop = span(p, 0.82, 1);
			const quiver =
				p > 0.07 ? Math.sin(p * 260) * 0.22 * (1 - span(p, 0.07, 0.28)) : 0;
			const rot = aim + quiver + drop * 0.9;
			const back = 27 + flight * 120;
			stamp(
				ctx,
				arrow,
				x - Math.cos(rot) * back,
				y - Math.sin(rot) * back + drop * drop * 70,
				62,
				{
					alpha: 1 - drop,
					rot,
				}
			);
			const hit = span(p, 0.07, 0.2);
			if (hit > 0 && hit < 1) {
				stamp(
					ctx,
					dust,
					x - Math.cos(aim) * 8,
					y - Math.sin(aim) * 8,
					10 + hit * 24,
					{
						alpha: 1 - hit,
					}
				);
			}
		});
	}, 3.3);
}

function ghost(ctx: Ctx, wave: number, scared: boolean) {
	ctx.beginPath();
	ctx.arc(0, -6, 18, Math.PI, 0);
	ctx.lineTo(18, 16);
	for (let i = 0; i <= 6; i += 1) {
		const x = 18 - i * 6;
		ctx.lineTo(x, 18 + (i % 2 === 0 ? 6 : -2) + Math.sin(wave + i) * 2);
	}
	ctx.closePath();
	inked(ctx, "#eef7f4", 4);
	ctx.fillStyle = INK;
	for (const x of [-7, 7]) {
		ctx.beginPath();
		ctx.ellipse(x, -7, 3.5, scared ? 7 : 5, 0, 0, TAU);
		ctx.fill();
	}
	ctx.beginPath();
	ctx.ellipse(0, 5, scared ? 6 : 4, scared ? 7 : 3, 0, 0, TAU);
	ctx.fill();
}

/** Ghost Conga: a line of little ghosts round the hat, led by one in a top
 * hat, with a straggler forever catching up. */
export function ghostConga(): UnusualEffect {
	return timed((ctx, t, front) => {
		for (let k = 3; k >= 0; k -= 1) {
			const late = k === 3 ? 0.35 + Math.sin(t * 1.7) * 0.35 : 0;
			const a = t * 1.3 - k * 0.72 - late;
			const p = orbit(a, 94, 24, HEAD.y - 14);
			if (p.z > 0 !== front) {
				continue;
			}
			ctx.save();
			ctx.translate(p.x, p.y + Math.sin(t * 6 - k * 1.4) * 8);
			const s = (k === 0 ? 1.05 : 0.88) + p.z * 0.12;
			ctx.scale(s, s);
			// Lean into the way it travels.
			ctx.rotate(-p.z * 0.28);
			ghost(ctx, t * 8 + k, k === 3);
			if (k === 0) {
				slab(ctx, -11, -41, 22, 19, "#3a3340", 2);
				slab(ctx, -18, -25, 36, 6, "#3a3340", 2);
				ctx.fillStyle = "#c23b32";
				ctx.fillRect(-10, -31, 20, 5);
			}
			ctx.restore();
		}
	}, 2.2);
}

function hatArt(kind: number): HTMLCanvasElement {
	return sprite(`hat-${kind}`, (ctx) => {
		if (kind === 0) {
			slab(ctx, -16, -20, 32, 30, "#3a3340");
			slab(ctx, -28, 8, 56, 10, "#3a3340", 4);
			slab(ctx, -16, -1, 32, 8, "#d8a12e", 0);
		} else if (kind === 1) {
			shape(
				ctx,
				[
					[-20, 16],
					[-18, -2],
					[-6, -12],
					[12, -8],
					[19, 6],
					[19, 16],
				],
				"#c23b32",
				4
			);
			slab(ctx, 8, 9, 23, 8, "#8f241f", 3);
			disc(ctx, -3, -13, 4, "#f3e7cd", 3);
		} else if (kind === 2) {
			shape(
				ctx,
				[
					[-4, -24],
					[4, -24],
					[16, 12],
					[-16, 12],
				],
				"#f2c53d",
				4
			);
			slab(ctx, -23, 11, 46, 8, "#f2c53d", 3);
			disc(ctx, 0, -24, 6, "#e4463a", 3);
		} else {
			ctx.beginPath();
			ctx.arc(0, 10, 22, Math.PI, 0);
			inked(ctx, "#5f7f4f", 4);
			slab(ctx, -28, 8, 56, 9, "#4d6940", 4);
			slab(ctx, -4, -19, 8, 9, "#4d6940", 2);
		}
	});
}

/** Hats on Hats: little hats drop on one at a time until the tower leans,
 * goes over and it all starts again. */
export function hatTower(): UnusualEffect {
	const hats = [0, 1, 3, 2].map(hatArt);
	return timed((ctx, t, front) => {
		if (!front) {
			return;
		}
		const p = cycle(t, 6);
		const fall = span(p, 0.76, 0.96);
		const sway = Math.sin(t * 5) * span(p, 0.3, 0.76) * 7;
		hats.forEach((hat, k) => {
			const drop = span(p, k * 0.14, k * 0.14 + 0.11);
			if (drop <= 0) {
				return;
			}
			const high = (k + 0.3) / 3.3;
			const side = k % 2 === 0 ? -1 : 1;
			const x =
				HEAD.x + sway * high + fall * (40 + k * 34) * (k === 0 ? -1 : side);
			const y =
				68 -
				k * 13 -
				(1 - drop * drop) * 60 +
				fall * fall * (50 + k * 40) -
				Math.sin(fall * Math.PI) * 18;
			stamp(ctx, hat, x, y, 54, {
				alpha: span(drop, 0, 0.3) * (1 - span(fall, 0.7, 1)),
				rot:
					(k % 2 === 0 ? -0.08 : 0.1) +
					sway * high * 0.02 +
					fall * side * (2 + k),
			});
		});
	}, 4.1);
}
