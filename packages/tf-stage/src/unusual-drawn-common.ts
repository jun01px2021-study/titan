// The simpler drawn unusuals, one idea and one motion each: a stitched heart,
// an open jar, loose paperwork, foul balls and pumpkins.

import {
	bang,
	cord,
	cycle,
	disc,
	HEAD,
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
import { blob, drawBlob, seededBetween, TAU } from "./unusual-paint";

function heartArt(): HTMLCanvasElement {
	return sprite("heart", (ctx) => {
		ctx.beginPath();
		ctx.moveTo(0, 27);
		ctx.bezierCurveTo(-36, 4, -34, -26, -15, -26);
		ctx.bezierCurveTo(-6, -26, 0, -19, 0, -13);
		ctx.bezierCurveTo(0, -19, 6, -26, 15, -26);
		ctx.bezierCurveTo(34, -26, 36, 4, 0, 27);
		inked(ctx, "#e8304a", 4);
		cord(
			ctx,
			[
				[-22, -8],
				[-19, -17],
				[-12, -19],
			],
			"#ff9aa6",
			3
		);
		ctx.save();
		ctx.translate(7, 1);
		ctx.rotate(-0.7);
		slab(ctx, -17, -6, 34, 12, "#f2d9a8", 5);
		slab(ctx, -6, -6, 12, 12, "#fff0cc", 1);
		ctx.restore();
	});
}

/** Circling Heart: one patched-up heart going round, beating twice a turn,
 * with the beats it drops behind it. */
export function circlingHeart(): UnusualEffect {
	const heart = heartArt();
	return timed((ctx, t, front) => {
		for (let k = 4; k >= 0; k -= 1) {
			const at = t - k * 0.28;
			const p = orbit(at * 1.6, 94, 24, HEAD.y - 14);
			if (p.z > 0 !== front) {
				continue;
			}
			const beat = cycle(at, 1.1);
			const thump =
				Math.sin(span(beat, 0, 0.18) * Math.PI) * 0.22 +
				Math.sin(span(beat, 0.24, 0.42) * Math.PI) * 0.14;
			const size = k === 0 ? 64 + p.z * 8 : 34 - k * 4;
			stamp(ctx, heart, p.x, p.y + (k === 0 ? 0 : k * 3), size * (1 + thump), {
				alpha: k === 0 ? 1 : 1 - k * 0.15,
				rot: Math.sin(at * 3.2) * 0.14,
			});
		}
	}, 0.9);
}

function jarArt(): HTMLCanvasElement {
	return sprite("jar", (ctx) => {
		slab(ctx, -18, -16, 36, 44, "#dff2f4", 9);
		slab(ctx, -14, -2, 28, 26, "#f4c516", 6);
		ctx.fillStyle = "#ffe766";
		ctx.fillRect(-13, -2, 26, 5);
		slab(ctx, -14, -26, 28, 10, "#b9c4c9", 3);
		cord(
			ctx,
			[
				[-11, -9],
				[-11, 18],
			],
			"#ffffff",
			3
		);
		slab(ctx, -6, 6, 16, 11, "#fff6e0", 2);
	});
}

function dropArt(): HTMLCanvasElement {
	return sprite("drop", (ctx) => {
		ctx.beginPath();
		ctx.moveTo(0, -28);
		ctx.bezierCurveTo(8, -10, 20, 0, 20, 10);
		ctx.arc(0, 10, 20, 0, Math.PI);
		ctx.bezierCurveTo(-20, 0, -8, -10, 0, -28);
		inked(ctx, "#ffd21f", 6);
	});
}

/** Open Jar: a jar tumbling round the hat with the lid off, leaving a line of
 * yellow drops that fall away. */
export function openJar(): UnusualEffect {
	const jar = jarArt();
	const drop = dropArt();
	const at = (time: number) => orbit(time * 1.7, 90, 20, HEAD.y - 28);
	return timed((ctx, t, front) => {
		// Drops leave on a fixed beat and keep falling where they left.
		const beat = 0.17;
		for (let n = 7; n >= 1; n -= 1) {
			const born = (Math.floor(t / beat) - n + 1) * beat;
			const age = t - born;
			const p = at(born);
			if (p.z > 0 === front) {
				stamp(ctx, drop, p.x, p.y + 14 + age * age * 95, 26 - age * 8, {
					alpha: 1 - span(age, 0.8, 1.2),
				});
			}
		}
		const p = at(t);
		if (p.z > 0 === front) {
			stamp(ctx, jar, p.x, p.y, 76 + p.z * 8, {
				rot: Math.sin(t * 2.6) * 0.6,
			});
		}
	}, 2.6);
}

function sheetArt(folder: boolean): HTMLCanvasElement {
	return sprite(folder ? "folder" : "sheet", (ctx) => {
		if (folder) {
			shape(
				ctx,
				[
					[-28, -18],
					[-10, -18],
					[-5, -12],
					[28, -12],
					[28, 20],
					[-28, 20],
				],
				"#dca95a"
			);
			slab(ctx, -19, -1, 38, 12, "#c4302a", 1);
			cord(
				ctx,
				[
					[-12, 5],
					[12, 5],
				],
				"#fff0dd",
				2.5
			);
			return;
		}
		shape(
			ctx,
			[
				[-20, -27],
				[10, -27],
				[21, -16],
				[21, 27],
				[-20, 27],
			],
			"#fbf6ea"
		);
		shape(
			ctx,
			[
				[10, -27],
				[10, -16],
				[21, -16],
			],
			"#cfc6b2",
			2.5
		);
		slab(ctx, -14, -19, 16, 17, "#8a8f96", 1);
		ctx.fillStyle = "#5a5048";
		for (const y of [4, 11, 18]) {
			ctx.fillRect(-13, y, y === 18 ? 18 : 28, 3);
		}
	});
}

/** Falling Paperwork: somebody's file coming down round both ears, each page
 * turning over as it goes. */
export function fallingPaperwork(seed: number): UnusualEffect {
	const between = seededBetween(seed);
	const pages = Array.from({ length: 8 }, (_, i) => {
		const front = i % 3 === 0;
		const side = i % 2 === 0 ? -1 : 1;
		return {
			art: sheetArt(i % 4 === 1),
			front,
			offset: (i * 0.38) % 1,
			period: between(3.2, 4),
			phase: between(0, TAU),
			// Pages in front keep to the sides, clear of the face.
			x: HEAD.x + side * (front ? between(84, 100) : between(35, 100)),
		};
	});
	return timed((ctx, t, front) => {
		for (const page of pages) {
			if (page.front !== front) {
				continue;
			}
			const p = cycle(t, page.period, page.offset);
			const sway = Math.sin(t * 2.2 + page.phase);
			const flip = Math.cos(t * 3 + page.phase);
			stamp(ctx, page.art, page.x + sway * 16, 26 + p * 160, 52, {
				alpha: span(p, 0, 0.08) * (1 - span(p, 0.85, 1)),
				rot: sway * 0.55,
				sx: Math.sign(flip || 1) * Math.max(0.25, Math.abs(flip)),
			});
		}
	}, 1.3);
}

function ballArt(): HTMLCanvasElement {
	return sprite("ball", (ctx) => {
		disc(ctx, 0, 0, 27, "#fbf5e8", 4);
		ctx.strokeStyle = "#cc2f27";
		ctx.lineWidth = 3;
		for (const side of [-1, 1]) {
			ctx.beginPath();
			ctx.arc(side * 36, 0, 24, side > 0 ? 2.3 : -0.85, side > 0 ? 3.98 : 0.85);
			ctx.stroke();
			for (let i = -2; i <= 2; i += 1) {
				const x = side * (36 - 24 * Math.cos(i * 0.3));
				const y = 24 * Math.sin(i * 0.3);
				ctx.beginPath();
				ctx.moveTo(x - 5, y - 2);
				ctx.lineTo(x + 5, y + 2);
				ctx.stroke();
			}
		}
	});
}

/** Foul Balls: baseballs lobbed in from either side that bonk off the hat. */
export function foulBalls(): UnusualEffect {
	const ball = ballArt();
	const star = bang();
	const at = (p: number, side: number) => {
		const inward = p < 0.5;
		const u = inward ? p * 2 : (p - 0.5) * 2;
		const far = inward ? 1 - u : u;
		return {
			x: HEAD.x + side * (inward ? far * 108 : -far * 112),
			y: inward
				? 52 + far * far * 70 - Math.sin(u * Math.PI) * 30
				: 52 - Math.sin(u * Math.PI * 0.75) * 36 + u * u * 40,
		};
	};
	return timed((ctx, t, front) => {
		if (!front) {
			return;
		}
		for (const [offset, side] of [
			[0, -1],
			[0.5, 1],
		] as const) {
			const p = cycle(t, 2.2, offset);
			const { x, y } = at(p, side);
			const alpha = span(p, 0, 0.06) * (1 - span(p, 0.9, 1));
			ctx.globalAlpha = alpha * 0.85;
			for (const lag of [0.05, 0.1]) {
				const q = at(Math.max(0, p - lag), side);
				cord(
					ctx,
					[
						[q.x, q.y],
						[(q.x + x) / 2, (q.y + y) / 2],
					],
					"#ffffff",
					7
				);
			}
			ctx.globalAlpha = 1;
			stamp(ctx, ball, x, y, 48, { alpha, rot: t * 9 * side });
			const hit = span(p, 0.5, 0.68);
			if (hit > 0 && hit < 1) {
				stamp(ctx, star, HEAD.x, 48, 46 + hit * 40, { alpha: 1 - hit * hit });
			}
		}
	}, 1.22);
}

function pumpkinArt(mood: number): HTMLCanvasElement {
	return sprite(`pumpkin-${mood}`, (ctx) => {
		cord(
			ctx,
			[
				[0, -17],
				[2, -26],
				[9, -29],
			],
			"#5e8a32",
			6
		);
		for (const [x, rx] of [
			[-14, 15],
			[14, 15],
			[0, 17],
		] as const) {
			ctx.beginPath();
			ctx.ellipse(x, 4, rx, 23, 0, 0, TAU);
			inked(ctx, x === 0 ? "#f28a1d" : "#d96f12");
		}
		const eye = (x: number) =>
			shape(
				ctx,
				[
					[x - 8, 1],
					[x, mood === 2 ? -3 : -11],
					[x + 8, 1],
				],
				"#ffe45c",
				2.5
			);
		eye(-11);
		eye(11);
		if (mood === 1) {
			disc(ctx, 0, 15, 8, "#ffe45c", 2.5);
			return;
		}
		shape(
			ctx,
			[
				[-20, 9],
				[-9, 14],
				[-4, 9],
				[4, 15],
				[10, 10],
				[20, 9],
				[9, 22],
				[-9, 22],
			],
			"#ffe45c",
			2.5
		);
	});
}

/** Pumpkin Committee: three lanterns holding a meeting over the hat. */
export function pumpkinCommittee(): UnusualEffect {
	const glow = blob(
		"rgba(255,190,60,0.85)",
		"rgba(255,120,20,0.4)",
		"rgba(255,90,0,0)"
	);
	const seats = [
		{ face: pumpkinArt(1), size: 66, x: 46, y: 70 },
		{ face: pumpkinArt(2), size: 66, x: 214, y: 70 },
		{ face: pumpkinArt(0), size: 72, x: 130, y: 50 },
	];
	return timed((ctx, t, front) => {
		if (front) {
			return;
		}
		seats.forEach((seat, i) => {
			const y = seat.y + Math.sin(t * 1.9 + i * 2.1) * 8;
			const flicker =
				0.7 + Math.sin(t * 11 + i * 5) * Math.sin(t * 7 + i) * 0.3;
			drawBlob(ctx, glow, seat.x, y, seat.size * 0.8, flicker);
			ctx.globalAlpha = 1;
			stamp(ctx, seat.face, seat.x, y, seat.size, {
				rot: Math.sin(t * 1.3 + i * 1.7) * 0.2,
			});
		});
	});
}
