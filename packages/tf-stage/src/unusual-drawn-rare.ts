// The rarer drawn unusuals, each a small scene that repeats: a sandvich with a
// hand after it, doves, a ring of stickies and rockets that burst.

import {
	bang,
	cord,
	cycle,
	disc,
	HEAD,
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

function sandvichArt(): HTMLCanvasElement {
	return sprite("sandvich", (ctx) => {
		shape(
			ctx,
			[
				[-28, 14],
				[28, 14],
				[24, 24],
				[-24, 24],
			],
			"#e2a852"
		);
		slab(ctx, -27, 6, 54, 9, "#c8574a", 3);
		shape(
			ctx,
			[
				[-30, 0],
				[30, 0],
				[22, 10],
				[12, 4],
				[2, 11],
				[-10, 4],
				[-22, 10],
			],
			"#7fc244",
			3
		);
		shape(
			ctx,
			[
				[-26, -6],
				[26, -6],
				[26, 1],
				[-26, 1],
			],
			"#ffd23c",
			3
		);
		ctx.beginPath();
		ctx.moveTo(-28, -6);
		ctx.quadraticCurveTo(-26, -26, 0, -25);
		ctx.quadraticCurveTo(26, -26, 28, -6);
		ctx.closePath();
		inked(ctx, "#e9b25c");
		cord(
			ctx,
			[
				[0, -14],
				[6, -30],
			],
			"#d9c9a0",
			2.5
		);
		disc(ctx, 7, -28, 5, "#6e8f34", 3);
	});
}

function handArt(): HTMLCanvasElement {
	// An open hand reaching up, sleeve at the bottom.
	return sprite("hand", (ctx) => {
		for (const [x, top] of [
			[-13, -20],
			[-3, -28],
			[7, -26],
			[16, -18],
		] as const) {
			cord(
				ctx,
				[
					[x * 0.7, 0],
					[x, top],
				],
				"#e8ae86",
				8
			);
		}
		cord(
			ctx,
			[
				[-8, 8],
				[-24, -4],
			],
			"#e8ae86",
			9
		);
		slab(ctx, -13, -6, 30, 22, "#e8ae86", 8);
		slab(ctx, -12, 10, 28, 11, "#3b332e", 2);
		slab(ctx, -14, 19, 32, 13, "#b83a32", 2);
	});
}

/** Circling Sandvich: two sandviches going round, shedding crumbs, while a
 * very large hand keeps coming up to get one. */
export function circlingSandvich(): UnusualEffect {
	const sandvich = sandvichArt();
	const hand = handArt();
	return timed((ctx, t, front) => {
		for (let k = 0; k < 2; k += 1) {
			const a = t * 1.5 + k * Math.PI;
			const p = orbit(a, 88, 24, HEAD.y - 22);
			if (p.z > 0 === front) {
				for (let c = 1; c <= 3; c += 1) {
					const fell = cycle(t, 0.9, c / 3 + k * 0.17);
					disc(
						ctx,
						p.x - 14 + c * 9,
						p.y + 12 + fell * 34,
						3.5 * (1 - fell),
						"#e9b25c",
						2
					);
				}
				stamp(ctx, sandvich, p.x, p.y, 58 + p.z * 9, {
					rot: Math.sin(t * 3 + k * 2) * 0.22,
				});
			}
		}
		if (!front) {
			return;
		}
		const turn = Math.floor(t / 3.4) % 2 === 0 ? -1 : 1;
		const p = cycle(t, 3.4);
		const up = span(p, 0.1, 0.42) - span(p, 0.62, 0.95);
		const grab = span(p, 0.42, 0.5) - span(p, 0.62, 0.7);
		if (up > 0) {
			stamp(ctx, hand, HEAD.x + turn * (112 - up * 20), 220 - up * 122, 78, {
				rot: -turn * 0.28,
				sx: -turn,
				sy: 1 - grab * 0.25,
			});
		}
	}, 1.45);
}

function doveArt(): HTMLCanvasElement {
	// Faces right.
	return sprite("dove", (ctx) => {
		shape(
			ctx,
			[
				[-30, -6],
				[-14, 0],
				[-28, 12],
			],
			"#dfe4ea",
			3
		);
		ctx.beginPath();
		ctx.ellipse(-1, 4, 20, 12, -0.15, 0, TAU);
		inked(ctx, "#ffffff", 6);
		disc(ctx, 17, -7, 9.5, "#ffffff", 6);
		shape(
			ctx,
			[
				[25, -9],
				[32, -5],
				[25, -3],
			],
			"#f0a128",
			2.5
		);
		disc(ctx, 19, -9, 1.5, "#2a1d14", 1.5);
		cord(
			ctx,
			[
				[22, -1],
				[13, 7],
				[2, 4],
			],
			"#c23b32",
			2
		);
	});
}

function wingArt(): HTMLCanvasElement {
	// Hinged at the middle of the sprite, pointing up.
	return sprite("wing", (ctx) => {
		shape(
			ctx,
			[
				[-9, 2],
				[-22, -20],
				[-13, -19],
				[-14, -30],
				[-4, -23],
				[-1, -31],
				[8, -16],
				[9, 0],
			],
			"#eef1f5",
			5.5
		);
	});
}

function featherArt(): HTMLCanvasElement {
	return sprite("feather", (ctx) => {
		ctx.beginPath();
		ctx.ellipse(0, 0, 27, 11, 0, 0, TAU);
		inked(ctx, "#ffffff", 6);
		cord(
			ctx,
			[
				[-30, 0],
				[20, 0],
			],
			"#aab4c0",
			3
		);
	});
}

/** Circling Doves: three of the Medic's birds flapping round the hat, and the
 * feathers they leave. */
export function circlingDoves(): UnusualEffect {
	const dove = doveArt();
	const wing = wingArt();
	const feather = featherArt();
	return timed((ctx, t, front) => {
		for (let k = 0; k < 5; k += 1) {
			if ((k % 2 === 0) !== front) {
				continue;
			}
			const p = cycle(t, 2.8, k / 5);
			const x = HEAD.x + (k - 2) * 45 + Math.sin(p * 9 + k) * 12;
			stamp(ctx, feather, x, 45 + p * (front ? 55 : 130), 30, {
				alpha: span(p, 0, 0.1) * (1 - span(p, 0.7, 1)),
				rot: Math.sin(p * 9 + k) * 0.8,
			});
		}
		for (let k = 0; k < 3; k += 1) {
			const a = t * 1.5 + (k * TAU) / 3;
			const p = orbit(a, 94, 26, HEAD.y - 26);
			if (p.z > 0 !== front) {
				continue;
			}
			// Flies the way it is going: left across the front, right behind.
			const face = p.z > 0 ? -1 : 1;
			const size = 64 + p.z * 9;
			const flap = Math.sin(t * 9 + k * 2);
			const y = p.y - flap * 3;
			stamp(ctx, wing, p.x + face * 4, y, size, {
				alpha: 0.9,
				rot: face * 0.4,
				sx: face * 0.8,
				sy: flap,
			});
			stamp(ctx, dove, p.x, y, size, { sx: face });
			stamp(ctx, wing, p.x - face * 4, y, size, {
				sx: face,
				sy: flap * 0.95 + 0.05,
			});
		}
	}, 0.55);
}

function stickyArt(lit: boolean): HTMLCanvasElement {
	return sprite(lit ? "sticky-lit" : "sticky", (ctx) => {
		for (let k = 0; k < 8; k += 1) {
			const a = (k * TAU) / 8;
			cord(
				ctx,
				[
					[0, 0],
					[Math.cos(a) * 25, Math.sin(a) * 25],
				],
				"#8d959e",
				6
			);
			disc(ctx, Math.cos(a) * 25, Math.sin(a) * 25, 4.5, "#c3c9cf", 2.5);
		}
		disc(ctx, 0, 0, 18, "#4a4f57", 4);
		disc(ctx, 0, 0, 9, lit ? "#ff3b30" : "#7a2620", 3);
		if (lit) {
			disc(ctx, -2.5, -2.5, 3, "#ffd9d2", 0.5);
		}
	});
}

/** Sticky Halo: stickies lobbed one by one into a crown over the hat, blinking,
 * then all set off down the line. */
export function stickyHalo(): UnusualEffect {
	const dark = stickyArt(false);
	const lit = stickyArt(true);
	const star = bang();
	const smoke = puff();
	const count = 6;
	return timed((ctx, t, front) => {
		const p = cycle(t, 5);
		for (let k = 0; k < count; k += 1) {
			const a = Math.PI + (k * TAU) / count + 0.5;
			const spot = orbit(a, 86, 27, HEAD.y - 28);
			if (spot.z > 0 !== front) {
				continue;
			}
			const thrown = span(p, k * 0.07, k * 0.07 + 0.12);
			const blast = span(p, 0.76 + k * 0.025, 0.96 + k * 0.025);
			if (thrown <= 0) {
				continue;
			}
			if (blast <= 0) {
				const x = HEAD.x + (spot.x - HEAD.x) * thrown;
				const y =
					190 + (spot.y - 190) * thrown - Math.sin(thrown * Math.PI) * 45;
				const blink = thrown === 1 && cycle(t, 0.6, -k / count) < 0.4;
				stamp(ctx, blink ? lit : dark, x, y, 50 + spot.z * 5, {
					rot: (1 - thrown) * 7,
				});
				continue;
			}
			stamp(ctx, smoke, spot.x, spot.y - blast * 18, 20 + blast * 30, {
				alpha: 1 - blast,
			});
			stamp(ctx, star, spot.x, spot.y, 34 + blast * 36, {
				alpha: 1 - span(blast, 0.45, 0.8),
				rot: k,
			});
		}
	}, 3);
}

function rocketArt(): HTMLCanvasElement {
	// Points right.
	return sprite("rocket", (ctx) => {
		shape(
			ctx,
			[
				[-17, -5],
				[-31, 0],
				[-17, 5],
			],
			"#ffd23c",
			3
		);
		for (const side of [-1, 1]) {
			shape(
				ctx,
				[
					[-17, side * 6],
					[-18, side * 18],
					[-4, side * 8],
				],
				"#c23b32",
				3
			);
		}
		slab(ctx, -18, -9, 34, 18, "#8a9478", 3);
		ctx.beginPath();
		ctx.moveTo(16, -10);
		ctx.quadraticCurveTo(32, -7, 32, 0);
		ctx.quadraticCurveTo(32, 7, 16, 10);
		ctx.closePath();
		inked(ctx, "#c23b32");
		ctx.fillStyle = "#f3e7cd";
		ctx.fillRect(2, -8, 6, 16);
	});
}

/** Rocket Crossfire: rockets climbing past each ear, crossing over the hat and
 * bursting on the far side, smoke and all. */
export function rocketCrossfire(): UnusualEffect {
	const rocket = rocketArt();
	const smoke = puff();
	const star = bang();
	const at = (u: number, side: number) => ({
		x: HEAD.x + side * (108 - u * 196),
		y: 190 - Math.sin(u * Math.PI * 0.62) * 150,
	});
	return timed((ctx, t, front) => {
		for (const [offset, side] of [
			[0, -1],
			[0.5, 1],
		] as const) {
			// The left rocket passes in front of the hat, the right one behind.
			if (side < 0 !== front) {
				continue;
			}
			const p = cycle(t, 2.8, offset);
			const u = span(p, 0, 0.72);
			for (let k = 9; k >= 1; k -= 1) {
				const v = u - k * 0.055;
				const age = p - v * 0.72;
				if (v > 0 && age < 0.4) {
					const s = at(v, side);
					stamp(ctx, smoke, s.x, s.y, 10 + age * 60, {
						alpha: 0.9 - age * 2.2,
					});
				}
			}
			const here = at(u, side);
			if (p < 0.72) {
				const next = at(u + 0.01, side);
				stamp(ctx, rocket, here.x, here.y, 70, {
					rot: Math.atan2(next.y - here.y, next.x - here.x),
				});
			} else {
				const blast = span(p, 0.72, 0.95);
				stamp(ctx, star, here.x, here.y, 40 + blast * 55, {
					alpha: 1 - span(blast, 0.5, 1),
					rot: blast,
				});
			}
		}
	}, 1.05);
}
