// The Epic drawn unusuals: a sentry small enough to patrol a hat brim, bread
// that comes out of a teleporter wrong, and a very small alien abduction.

import {
	bang,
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

function sentryArt(): HTMLCanvasElement {
	// The head of the gun, facing right.
	return sprite("sentry-head", (ctx) => {
		for (const y of [-6, 6]) {
			slab(ctx, 6, y - 4, 24, 8, "#8d959e", 2);
			slab(ctx, 26, y - 5, 6, 10, "#4a4f57", 1);
		}
		slab(ctx, -22, -15, 33, 29, "#c0513c", 8);
		slab(ctx, -30, -7, 10, 17, "#8d959e", 3);
		disc(ctx, -6, -3, 6, "#ffe45c", 3);
		cord(
			ctx,
			[
				[-12, -15],
				[-15, -27],
			],
			"#8d959e",
			2.5
		);
		disc(ctx, -15, -27, 4, "#ff3b30", 2.5);
	});
}

function wrenchArt(): HTMLCanvasElement {
	return sprite("wrench", (ctx) => {
		cord(
			ctx,
			[
				[0, 26],
				[0, -8],
			],
			"#c23b32",
			10
		);
		shape(
			ctx,
			[
				[-7, -8],
				[-16, -17],
				[-13, -29],
				[-5, -31],
				[-5, -19],
				[5, -19],
				[5, -31],
				[13, -29],
				[16, -17],
				[7, -8],
			],
			"#c3c9cf"
		);
	});
}

function legs(ctx: Ctx, x: number, y: number, step: number) {
	for (const [dx, lift] of [
		[-17, step],
		[0, -step],
		[17, step],
	] as const) {
		const foot = y + 25 - Math.max(0, lift) * 6;
		cord(
			ctx,
			[
				[x, y + 6],
				[x + dx, foot],
			],
			"#8d959e",
			5
		);
		slab(ctx, x + dx - 6, foot - 2, 12, 6, "#4a4f57", 2);
	}
}

/** The muzzle flash and two rounds on their way out. */
function shots(
	ctx: Ctx,
	t: number,
	p: { x: number; y: number },
	face: number,
	kick: number
) {
	stamp(ctx, bang(), p.x + face * 46, p.y - 5, 20 + kick * 4, {
		rot: t * 13,
	});
	for (let k = 0; k < 2; k += 1) {
		const fly = cycle(t, 0.3, k / 2);
		const x = p.x + face * (46 + fly * 48);
		cord(
			ctx,
			[
				[x, p.y - 7 + k * 6],
				[x + face * 9, p.y - 7 + k * 6],
			],
			"#ffd23c",
			3
		);
	}
}

/** Casings drop out of the back. */
function casings(
	ctx: Ctx,
	t: number,
	p: { x: number; y: number },
	face: number
) {
	for (let k = 0; k < 3; k += 1) {
		const drop = cycle(t, 0.8, k / 3);
		slab(
			ctx,
			p.x - face * (30 + drop * 20),
			p.y - 14 - Math.sin(drop * Math.PI) * 14 + drop * 34,
			4,
			7,
			"#e0b23c",
			1
		);
	}
}

/** Pocket Sentry: a tiny sentry walking laps of the hat, firing outwards,
 * with a wrench following that keeps tapping it. */
export function pocketSentry(): UnusualEffect {
	const head = sentryArt();
	const wrench = wrenchArt();
	const spark = glint();
	return timed((ctx, t, front) => {
		const a = t * 0.85;
		const p = orbit(a, 84, 26, HEAD.y - 22);
		const face = p.x < HEAD.x ? -1 : 1;
		const firing = cycle(t, 2) < 0.6;
		const w = orbit(a - 0.95, 84, 26, HEAD.y - 22);
		const swing = cycle(t, 0.7);
		if (w.z > 0 === front) {
			const tilt = -1.1 + span(swing, 0.45, 0.7) * 2;
			stamp(ctx, wrench, w.x, w.y, 50, { rot: tilt * (w.x < p.x ? 1 : -1) });
			if (swing > 0.66 && swing < 0.92) {
				stamp(ctx, spark, (w.x + p.x) / 2, p.y - 12, 28, { rot: t * 4 });
			}
		}
		if (p.z > 0 !== front) {
			return;
		}
		const kick = firing ? Math.abs(Math.sin(t * 26)) * 3 : 0;
		legs(ctx, p.x, p.y, Math.sin(t * 8));
		stamp(ctx, head, p.x - face * kick, p.y - 6, 92, {
			rot: face * -0.08 + Math.sin(t * 2) * 0.1,
			sx: face,
		});
		if (firing) {
			shots(ctx, t, p, face, kick);
		}
		casings(ctx, t, p, face);
	}, 0.45);
}

function loafArt(alive: boolean, open: boolean): HTMLCanvasElement {
	return sprite(`loaf-${alive}-${open}`, (ctx) => {
		ctx.beginPath();
		ctx.moveTo(-24, 22);
		ctx.lineTo(-24, -2);
		ctx.bezierCurveTo(-36, -28, -8, -30, 0, -22);
		ctx.bezierCurveTo(8, -30, 36, -28, 24, -2);
		ctx.lineTo(24, 22);
		ctx.closePath();
		inked(ctx, "#d9913d", 4);
		if (!alive) {
			slab(ctx, -18, -10, 36, 26, "#f7dfa4", 6);
			return;
		}
		disc(ctx, -2, -10, 10, "#fffbee", 3);
		disc(ctx, 0, -9, 4.5, "#2a1d14", 1);
		const gape = open ? 17 : 6;
		slab(ctx, -19, 4, 38, gape, "#6e1f1a", 4);
		for (let x = -18; x < 16; x += 9) {
			shape(
				ctx,
				[
					[x, 4],
					[x + 8, 4],
					[x + 4, 11],
				],
				"#ffffff",
				2
			);
			shape(
				ctx,
				[
					[x, 4 + gape],
					[x + 8, 4 + gape],
					[x + 4, gape - 2],
				],
				"#ffffff",
				2
			);
		}
	});
}

function ring(
	ctx: Ctx,
	cy: number,
	rx: number,
	spin: number,
	front: boolean,
	color: string
) {
	for (let k = 0; k < 9; k += 1) {
		const a = spin + (k * TAU) / 9;
		if (Math.sin(a + 0.2) > 0 !== front) {
			continue;
		}
		const points = [0, 0.2, 0.4].map((d) => {
			const p = orbit(a + d, rx, rx * 0.26, cy);
			return [p.x, p.y] as const;
		});
		cord(ctx, points, color, 5);
	}
}

/** Bread Teleport: a plain loaf goes into the swirl on the left, and what
 * comes out on top of the hat has teeth. */
export function breadTeleport(): UnusualEffect {
	const loaf = loafArt(false, false);
	const shut = loafArt(true, false);
	const gape = loafArt(true, true);
	const spark = glint();
	const glow = blob(
		"rgba(150,230,255,0.95)",
		"rgba(60,160,255,0.45)",
		"rgba(30,90,220,0)"
	);
	const sparks = (ctx: Ctx, x: number, y: number, u: number) => {
		for (let k = 0; k < 7; k += 1) {
			const a = (k * TAU) / 7 + u * 3;
			stamp(
				ctx,
				spark,
				x + Math.cos(a) * (12 + u * 40),
				y + Math.sin(a) * (12 + u * 30),
				22 * (1 - u)
			);
		}
	};
	return timed((ctx, t, front) => {
		ring(ctx, HEAD.y - 4, 92, t * 1.8, front, "#58c4f0");
		ring(ctx, HEAD.y + 12, 78, -t * 2.3, front, "#e8853d");
		const p = cycle(t, 5);
		const go = span(p, 0.02, 0.24);
		if (!front) {
			drawBlob(ctx, glow, 40, 56, 38, 1 - span(p, 0.3, 0.42));
			drawBlob(
				ctx,
				glow,
				HEAD.x,
				40,
				54,
				span(p, 0.3, 0.38) - span(p, 0.86, 0.95)
			);
			ctx.globalAlpha = 1;
			return;
		}
		if (p < 0.27) {
			stamp(
				ctx,
				loaf,
				110 - go * 70,
				30 + go * 26,
				56 * (1 - span(p, 0.2, 0.27)),
				{
					rot: -go * go * 9,
				}
			);
		}
		const out = span(p, 0.34, 0.46);
		const gone = span(p, 0.86, 0.95);
		if (out > 0 && gone < 1) {
			const chomp = cycle(t, 0.5) < 0.5;
			const size = 78 * (out + Math.sin(out * Math.PI) * 0.3);
			stamp(ctx, chomp ? gape : shut, HEAD.x, 40 - (chomp ? 4 : 0), size, {
				rot: Math.sin(t * 5) * 0.14,
				alpha: 1 - gone,
				sx: 1 - gone * 0.6,
				sy: 1 + gone * 0.5,
			});
		}
		if (p > 0.22 && p < 0.34) {
			sparks(ctx, 40, 56, span(p, 0.22, 0.34));
		}
		if (p > 0.34 && p < 0.52) {
			sparks(ctx, HEAD.x, 40, span(p, 0.34, 0.52));
		}
	}, 2.8);
}

function saucerArt(phase: number): HTMLCanvasElement {
	return sprite(`saucer-${phase}`, (ctx) => {
		ctx.beginPath();
		ctx.arc(0, -3, 14, Math.PI, 0);
		inked(ctx, "#9be7d8", 3);
		ctx.beginPath();
		ctx.ellipse(0, 3, 31, 11, 0, 0, TAU);
		inked(ctx, "#aeb8c4", 3);
		ctx.fillStyle = INK;
		ctx.fillRect(-27, 2, 54, 2);
		for (let k = 0; k < 4; k += 1) {
			disc(
				ctx,
				-19 + k * 12.6,
				8,
				3.5,
				(k + phase) % 2 === 0 ? "#ffe45c" : "#ff5a48",
				1.5
			);
		}
	});
}

function gnomeArt(): HTMLCanvasElement {
	return sprite("gnome", (ctx) => {
		slab(ctx, -13, 6, 26, 20, "#3c78b0", 6);
		disc(ctx, 0, -1, 10, "#f0b98e", 3);
		shape(
			ctx,
			[
				[-11, 0],
				[-6, 7],
				[0, 3],
				[6, 7],
				[11, 0],
				[0, 22],
			],
			"#ffffff",
			2.5
		);
		shape(
			ctx,
			[
				[-13, -5],
				[3, -31],
				[13, -5],
			],
			"#d63a30",
			3
		);
		ctx.fillStyle = INK;
		ctx.fillRect(-5, -3, 3, 3);
		ctx.fillRect(3, -3, 3, 3);
		slab(ctx, -13, 24, 10, 6, "#5a3a22", 2);
		slab(ctx, 3, 24, 10, 6, "#5a3a22", 2);
	});
}

/** Tiny Abduction: a saucer parked over the hat, beaming up a garden gnome
 * that does not stay taken. */
export function tinyAbduction(): UnusualEffect {
	const lights = [saucerArt(0), saucerArt(1)];
	const gnome = gnomeArt();
	const spark = glint();
	return timed((ctx, t, front) => {
		const p = cycle(t, 4.5);
		const x = HEAD.x + Math.sin(t * 1.4) * 14;
		const y = 31 + Math.sin(t * 2.6) * 4;
		const beam = span(p, 0.03, 0.12) - span(p, 0.68, 0.76);
		if (!front) {
			if (beam > 0) {
				const fill = ctx.createLinearGradient(0, y, 0, 110);
				fill.addColorStop(0, "rgba(60,225,125,0.95)");
				fill.addColorStop(1, "rgba(60,225,125,0.35)");
				ctx.globalAlpha = beam;
				ctx.fillStyle = fill;
				ctx.beginPath();
				ctx.moveTo(x - 17, y + 8);
				ctx.lineTo(x + 17, y + 8);
				ctx.lineTo(HEAD.x + 66, 118);
				ctx.lineTo(HEAD.x - 66, 118);
				ctx.fill();
				for (let k = 0; k < 3; k += 1) {
					const u = cycle(t, 0.9, k / 3);
					const half = 66 - u * 49;
					const at = 112 - u * 74;
					cord(
						ctx,
						[
							[x - half * 0.8, at],
							[x, at + 6],
							[x + half * 0.8, at],
						],
						"#c9ffd9",
						2
					);
				}
				ctx.globalAlpha = 1;
			}
			return;
		}
		// Up the beam it goes; later it is dropped back, spinning.
		const up = span(p, 0.14, 0.64);
		if (up < 1) {
			stamp(
				ctx,
				gnome,
				x + Math.sin(t * 5) * 8 * up,
				80 - up * 48,
				66 * (1 - up * up * 0.55),
				{
					alpha: beam,
					rot: Math.sin(t * 3) * 0.5,
				}
			);
		}
		const drop = span(p, 0.78, 1);
		if (drop > 0) {
			stamp(
				ctx,
				gnome,
				x + drop * 100,
				y + 6 + drop * drop * 130 - drop * 30,
				42,
				{
					alpha: 1 - span(drop, 0.8, 1),
					rot: drop * 11,
				}
			);
		}
		stamp(ctx, lights[Math.floor(t * 2) % 2] ?? gnome, x, y, 108, {
			rot: Math.sin(t * 1.4 + 1.5) * 0.12,
		});
		if (p > 0.64 && p < 0.76) {
			stamp(
				ctx,
				spark,
				x + 26,
				y - 14,
				30 * Math.sin(span(p, 0.64, 0.76) * Math.PI)
			);
		}
	}, 1.7);
}
