// The moving effects of a profile theme (#1835) on one canvas. Everything is
// measured in the pixels of a wide screen; a tile of the designer shows the
// same scene smaller. No React, and nothing here runs on the server.
import type { ThemeEffect } from "@hype/contracts/theme-scenery";

import { glow, PAINTERS, type Painter, type Pen } from "./paint";
import { EFFECT_SPECS, type EffectSpec } from "./specs";

const TURN = Math.PI * 2;
/** The screen the counts of specs.ts are for. */
const SCREEN = 1600 * 900;
/** As many pictures as one effect draws, whatever the screen. */
const MOST = 320;
/** A sprite is drawn once, this many pixels wide at most. */
const SPRITE_MAX = 320;

/** The size of the scene, and whether it is night. */
export interface Field {
	height: number;
	night: boolean;
	/** Pixels of the canvas for each pixel of the scene. */
	sharp: number;
	width: number;
}

export interface Show {
	draw: (pen: Pen) => void;
	/** Moves everything on by this many seconds. */
	move: (seconds: number) => void;
}

const { random } = Math;
const between = (min: number, max: number): number =>
	min + random() * (max - min);
/** `at` brought back into 0 to `size`, from either side. */
export const wrap = (at: number, size: number): number =>
	((at % size) + size) % size;

/** How many pictures an effect draws on this field. */
export function countOf(count: number, amount: number, field: Field): number {
	const area = (field.width * field.height) / SCREEN;
	const room = Math.min(1.25, Math.max(0.3, area));
	return Math.max(1, Math.min(MOST, Math.round((count * room * amount) / 50)));
}

/** Draws each picture once in each colour. */
function spritesOf(
	painters: readonly Painter[],
	colours: readonly string[],
	pixels: number
): HTMLCanvasElement[] {
	const size = Math.max(8, Math.min(SPRITE_MAX, Math.ceil(pixels)));
	return painters.flatMap((paint) =>
		colours.map((colour) => {
			const canvas = document.createElement("canvas");
			canvas.width = size;
			canvas.height = size;
			const pen = canvas.getContext("2d");
			if (pen) {
				pen.scale(size / 100, size / 100);
				pen.translate(50, 50);
				paint(pen, colour);
			}
			return canvas;
		})
	);
}

const coloursOf = (
	{ colours, day }: Pick<EffectSpec, "colours" | "day">,
	{ color }: ThemeEffect,
	night: boolean
): readonly string[] => {
	if (color) {
		return [color];
	}
	return night ? colours : (day ?? colours);
};

interface Mote {
	/** Where it is in its swing, its beat and its glow. */
	beat: number;
	/** 0.45 far away, 1 near. */
	near: number;
	spin: number;
	sprite: HTMLCanvasElement;
	turn: number;
	x: number;
	y: number;
}

/** A light over the whole sky, now and then. Never a flicker. */
function skyFlash(field: Field) {
	let light = 0;
	let wait = between(2, 5);
	return {
		draw: (pen: Pen) => {
			if (light > 0.01) {
				pen.globalAlpha = light * 0.3;
				pen.fillStyle = "#e8f1ff";
				pen.fillRect(0, 0, field.width, field.height);
			}
		},
		move: (seconds: number) => {
			light *= Math.exp(-3.5 * seconds);
			wait -= seconds;
			if (wait <= 0) {
				light = 1;
				wait = between(5, 11);
			}
		},
	};
}

/** Many small pictures that fall, rise, hover or turn. */
function drift(spec: EffectSpec, effect: ThemeEffect, field: Field): Show {
	const size = (spec.size * effect.size) / 100;
	const speed = (spec.speed * effect.speed) / 100;
	const pace = effect.speed / 100;
	const angle = (effect.direction / 360) * TURN;
	const [dx, dy] = [Math.sin(angle), -Math.cos(angle)];
	const sprites = spritesOf(
		PAINTERS[effect.id] ?? [],
		coloursOf(spec, effect, field.night),
		size * field.sharp
	);
	// What leaves on one side comes back on the other, out of sight.
	const edge = size / 2 + (spec.sway ?? 0);
	const wide = field.width + edge * 2;
	const tall = field.height + edge * 2;
	const count = countOf(spec.count, effect.amount, field);
	// Rows and columns, a little out of line: spread out, never a grid.
	const columns = Math.max(1, Math.round(Math.sqrt((count * wide) / tall)));
	const rows = Math.ceil(count / columns);
	const motes = Array.from(
		{ length: count },
		(_, i): Mote => ({
			beat: random() * TURN,
			near: spec.move === "turn" ? between(0.5, 1) : between(0.45, 1),
			spin: (spec.spin ?? 0) * TURN * between(0.4, 1) * (i % 2 === 0 ? 1 : -1),
			sprite: sprites[
				Math.floor(random() * sprites.length)
			] as HTMLCanvasElement,
			turn: spec.spin ? random() * TURN : 0,
			x: (((i % columns) + random()) / columns) * wide,
			y: ((Math.floor(i / columns) + random()) / rows) * tall,
		})
	).filter(({ sprite }) => sprite);
	const flash = spec.flash ? skyFlash(field) : undefined;
	let clock = random() * 60;

	const place = (pen: Pen, mote: Mote) => {
		const { beat, near, sprite, turn, x, y } = mote;
		const at = clock * pace;
		const swing = Math.sin(at * 0.9 + beat);
		const side = (spec.sway ?? 0) * swing * near;
		const width = size * near;
		pen.save();
		pen.translate(x - edge - dy * side, y - edge + dx * side);
		if (spec.aligned) {
			pen.rotate(angle);
		} else {
			pen.rotate(turn + (spec.tilt ?? 0) * TURN * swing);
		}
		if (spec.tumble) {
			pen.scale(1, Math.cos(at * spec.tumble * TURN + beat));
		}
		if (spec.flap) {
			const wing = Math.sin(at * spec.flap * TURN + beat);
			pen.scale(0.72 + 0.28 * wing, 1);
		}
		const glowing = spec.twinkle
			? 0.5 + 0.5 * Math.sin(at * spec.twinkle * TURN + beat * 3)
			: 1;
		pen.globalAlpha = spec.alpha * (0.55 + 0.45 * near) * glowing;
		pen.drawImage(sprite, -width / 2, -width / 2, width, width);
		pen.restore();
	};

	return {
		draw: (pen) => {
			flash?.draw(pen);
			for (const mote of motes) {
				place(pen, mote);
			}
		},
		move: (seconds) => {
			clock += seconds;
			flash?.move(seconds);
			for (const mote of motes) {
				const step = speed * mote.near * seconds;
				if (spec.move === "hover") {
					const way = mote.beat + Math.sin(clock * 0.37 + mote.beat * 5) * 2.4;
					mote.x = wrap(mote.x + Math.cos(way) * step, wide);
					mote.y = wrap(mote.y + Math.sin(way) * step, tall);
				} else {
					mote.x = wrap(mote.x + dx * step, wide);
					mote.y = wrap(mote.y + dy * step, tall);
				}
				mote.turn += mote.spin * pace * seconds;
			}
		},
	};
}

/** A flash of lightning from the top edge, as a list of points. */
function boltOf({ height, width }: Field): [number, number][] {
	const end = height * between(0.45, 0.8);
	const points: [number, number][] = [[width * between(0.08, 0.92), -10]];
	while ((points.at(-1)?.[1] ?? end) < end) {
		const [x, y] = points.at(-1) ?? [0, 0];
		points.push([x + between(-46, 46), y + between(18, 52)]);
	}
	return points;
}

function trace(pen: Pen, points: readonly [number, number][]): void {
	pen.beginPath();
	for (const [x, y] of points) {
		pen.lineTo(x, y);
	}
	pen.stroke();
}

/** Bolts that strike one at a time; the sky glows with them and calms down. */
function lightning(effect: ThemeEffect, field: Field): Show {
	const colour = effect.color ?? (field.night ? "#cfe0ff" : "#6f8fd8");
	const strike = () => {
		const main = boltOf(field);
		const fork = main[Math.floor(main.length / 2)] ?? [0, 0];
		const lean = random() < 0.5 ? -1 : 1;
		const branch = Array.from({ length: 5 }, (_, i): [number, number] => [
			fork[0] + lean * i * between(18, 34),
			fork[1] + i * between(14, 30),
		]);
		return { branch, main };
	};
	let bolt = strike();
	let light = 1;
	// Between two strikes, so that it never flickers: 1.5 seconds at least.
	const pause = () =>
		Math.max(1.5, (between(3, 8) * 50 * 100) / (effect.amount * effect.speed));
	let wait = pause();
	return {
		draw: (pen) => {
			if (light < 0.02) {
				return;
			}
			pen.globalAlpha = light * 0.16;
			pen.fillStyle = colour;
			pen.fillRect(0, 0, field.width, field.height);
			pen.lineJoin = "round";
			pen.lineCap = "round";
			const width = effect.size / 100;
			for (const [line, alpha, style] of [
				[16, 0.18, colour],
				[7, 0.4, colour],
				[2.6, 1, "#ffffff"],
			] as const) {
				pen.globalAlpha = light * alpha;
				pen.strokeStyle = style;
				pen.lineWidth = line * width;
				trace(pen, bolt.main);
				pen.lineWidth = line * width * 0.55;
				trace(pen, bolt.branch);
			}
		},
		move: (seconds) => {
			light *= Math.exp(-2.6 * seconds);
			wait -= seconds;
			if (wait <= 0) {
				bolt = strike();
				light = 1;
				wait = pause();
			}
		},
	};
}

const FIREWORK_COLOURS = [
	"#ff6b6b",
	"#ffc14d",
	"#6bd98a",
	"#5cb8ff",
	"#c48bff",
	"#ff8fc4",
];
const FIREWORK_SPARKS = 34;
const FIREWORK_SECONDS = 2.2;

interface Burst {
	age: number;
	reach: number;
	sparks: { angle: number; far: number }[];
	sprite: HTMLCanvasElement | undefined;
	x: number;
	y: number;
}

/** Fireworks high over the land, some of them on their way out at any time. */
function fireworks(effect: ThemeEffect, field: Field): Show {
	const sprites = spritesOf(
		[glow],
		effect.color ? [effect.color] : FIREWORK_COLOURS,
		34 * field.sharp
	);
	const pace = effect.speed / 100;
	const size = effect.size / 100;
	const burst = (age: number): Burst => ({
		age,
		reach: between(90, 170) * size,
		sparks: Array.from({ length: FIREWORK_SPARKS }, (_, i) => ({
			angle: ((i + random() * 0.7) / FIREWORK_SPARKS) * TURN,
			far: between(0.55, 1),
		})),
		sprite: sprites[Math.floor(random() * sprites.length)],
		x: field.width * between(0.06, 0.94),
		y: field.height * between(0.08, 0.5),
	});
	const count = Math.max(1, Math.round(countOf(6, effect.amount, field)));
	const bursts = Array.from({ length: count }, (_, i) =>
		burst((i / count) * FIREWORK_SECONDS * 1.6)
	);
	return {
		draw: (pen) => {
			for (const { age, reach, sparks, sprite, x, y } of bursts) {
				const t = age / FIREWORK_SECONDS;
				if (t >= 1 || !sprite) {
					continue;
				}
				const out = 1 - (1 - t) ** 3;
				const width = 22 * size * (1 - t * 0.6);
				pen.globalAlpha = Math.min(1, t * 12) * (1 - t) ** 0.8;
				for (const { angle, far } of sparks) {
					const way = reach * far * out;
					pen.drawImage(
						sprite,
						x + Math.cos(angle) * way - width / 2,
						y + Math.sin(angle) * way + 60 * t * t - width / 2,
						width,
						width
					);
				}
			}
		},
		move: (seconds) => {
			for (const [i, one] of bursts.entries()) {
				one.age += seconds * pace;
				if (one.age > FIREWORK_SECONDS * 1.6) {
					bursts[i] = burst(-random());
				}
			}
		},
	};
}

/** What an effect draws on this field, or undefined for an unknown one. */
export function showOf(effect: ThemeEffect, field: Field): Show | undefined {
	if (effect.id === "lightning") {
		return lightning(effect, field);
	}
	if (effect.id === "fireworks") {
		return fireworks(effect, field);
	}
	const spec = EFFECT_SPECS[effect.id];
	return spec && drift(spec, effect, field);
}
