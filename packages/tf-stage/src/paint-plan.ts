// What a war paint or weapon skin looks like, worked out from its recipe
// (paints/<kit>.json, written by tools/tf-assets/paints.py). TF2 keeps no
// finished picture of a painted weapon: it lays one together from patterns,
// bare metal, dirt and scratches. This file turns the recipe of one weapon in
// one wear into the layers to draw; paint-layers.ts draws them. No three.js,
// no DOM.

import { z } from "zod";

import type { PaintPick } from "./paint-kits";
import type { TeamId } from "./team";

const PAINT_VERSION = 1;

const text = z.string().max(300);

/** A step's input levels, as TF2 writes them: from 0 to 255, and white is
 * black + range. */
const levelFields = {
	black: text.optional(),
	gamma: text.optional(),
	range: text.optional(),
};

const pictureStep = z.object({
	...levelFields,
	blu: text.optional(),
	flipU: text.optional(),
	flipV: text.optional(),
	red: text.optional(),
	scale: text.optional(),
	tex: text.optional(),
	turn: text.optional(),
	u: text.optional(),
	v: text.optional(),
});
type PictureStep = z.infer<typeof pictureStep>;

const groupsStep = z.object({ groups: text, pick: z.array(text) });

interface StickerStep {
	bl: string;
	black?: string;
	gamma?: string;
	on: Step;
	range?: string;
	stickers: [string, string][];
	tl: string;
	tr: string;
}

type Step =
	| PictureStep
	| StickerStep
	| z.infer<typeof groupsStep>
	| { add: Step[] }
	| { lerp: Step[] }
	| { mul: Step[] };

const stepSchema: z.ZodType<Step> = z.lazy(() =>
	z.union([
		z.object({ mul: z.array(stepSchema) }).strict(),
		z.object({ add: z.array(stepSchema) }).strict(),
		z.object({ lerp: z.array(stepSchema).length(3) }).strict(),
		groupsStep.strict(),
		z
			.object({
				...levelFields,
				bl: text,
				on: stepSchema,
				stickers: z.array(z.tuple([text, text])),
				tl: text,
				tr: text,
			})
			.strict(),
		pictureStep.strict(),
	])
);

const variables = z.record(z.string(), text);

/** paints/<kit>.json. */
export const paintSchema = z.object({
	trees: z.array(stepSchema).min(1),
	v: z.literal(PAINT_VERSION),
	vars: variables,
	/** By the weapon's definition index; a wear per entry, best first. */
	weapons: z.record(
		z.string(),
		z.object({
			vars: variables,
			wears: z
				.array(z.object({ tree: z.number().int().min(0), vars: variables }))
				.min(1),
		})
	),
});
export type WeaponPaint = z.infer<typeof paintSchema>;

/** Black point, white point and power of a layer, on its sRGB numbers. */
export type Levels = readonly [number, number, number];
/** Where a layer reads its picture, from where it is drawn on the weapon's
 * texture: u = a*x + b*y + c, v = d*x + e*y + f. */
export type Move = readonly [number, number, number, number, number, number];

export type Layer =
	| { kind: "add" | "lerp" | "mul"; parts: Layer[] }
	| { kind: "groups"; path: string; pick: number[] }
	| { kind: "picture"; levels: Levels; move: Move; path: string }
	| { kind: "sticker"; levels: Levels; move: Move; on: Layer; path: string };

const SPACES = /\s+/;
const PICTURE_EXTENSION = /\.(tga|vtf|psd)$/;
const BACKSLASHES = /\\/g;
const LEADING_SLASHES = /^\/+/;

/** The file of a picture, as paints.py names it. */
const pathOf = (name: string): string =>
	name
		.trim()
		.toLowerCase()
		.replace(BACKSLASHES, "/")
		.replace(LEADING_SLASHES, "")
		.replace(PICTURE_EXTENSION, "");

const numbers = (value: string): number[] =>
	value.split(SPACES).filter(Boolean).map(Number).filter(Number.isFinite);

/** Numbers from 0 to 1, the same ones for the same seed (mulberry32). TF2
 * lays each copy of an item its own way; here every copy looks the same. */
function dice(seed: number): () => number {
	let state = seed;
	return () => {
		// biome-ignore-start lint/suspicious/noBitwiseOperators: the generator works on the bits of a number
		state = (state + 0x6d_2b_79_f5) | 0;
		let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
		mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
		return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
		// biome-ignore-end lint/suspicious/noBitwiseOperators: the generator works on the bits of a number
	};
}

const LEVEL_STEPS = 255;

/** Reads the texts of a recipe: "$name" is a variable, "65 85" any number
 * from 65 to 85. */
class Reader {
	readonly roll: () => number;
	readonly team: TeamId;
	readonly vars: Readonly<Record<string, string>>;

	constructor(
		vars: Readonly<Record<string, string>>,
		team: TeamId,
		roll: () => number
	) {
		this.roll = roll;
		this.team = team;
		this.vars = vars;
	}

	text(value = ""): string {
		return value.startsWith("$") ? (this.vars[value.slice(1)] ?? "") : value;
	}

	number(value: string | undefined, none: number): number {
		const [low = none, high = low] = numbers(this.text(value));
		return high === low ? low : low + (high - low) * this.roll();
	}

	point(value: string): [number, number] {
		const [u = 0, v = 0] = numbers(this.text(value));
		return [u, v];
	}

	/** A range of nothing makes all of the layer white: it is off then. */
	levels(step: { black?: string; gamma?: string; range?: string }): Levels {
		const black = this.number(step.black, 0) / LEVEL_STEPS;
		const gamma = this.number(step.gamma, 1);
		return [
			black,
			black + this.number(step.range, LEVEL_STEPS) / LEVEL_STEPS,
			gamma > 0 ? 1 / gamma : 1,
		];
	}
}

/** Scaled, turned, then moved. */
function moveOf(step: PictureStep, read: Reader): Move {
	const turn = (read.number(step.turn, 0) * Math.PI) / 180;
	const u = read.number(step.u, 0);
	const v = read.number(step.v, 0);
	const scale = read.number(step.scale, 1);
	const across = read.number(step.flipU, 0) > 0 ? -scale : scale;
	const down = read.number(step.flipV, 0) > 0 ? -scale : scale;
	const cos = Math.cos(turn);
	const sin = Math.sin(turn);
	return [cos * across, -sin * down, u, sin * across, cos * down, v];
}

/** A sticker smaller than this has no place on the weapon: the recipes park
 * the ones a weapon does not use in a corner. */
const SMALLEST_STICKER = 1e-5;

/** The move that lays a picture into the corner points; null when they hold
 * no area. */
function stickerMove(
	[left, top]: readonly [number, number],
	right: readonly [number, number],
	below: readonly [number, number]
): Move | null {
	const [ax, ay] = [right[0] - left, right[1] - top];
	const [bx, by] = [below[0] - left, below[1] - top];
	const area = ax * by - ay * bx;
	if (Math.abs(area) < SMALLEST_STICKER) {
		return null;
	}
	return [
		by / area,
		-bx / area,
		(bx * top - by * left) / area,
		-ay / area,
		ax / area,
		(ay * left - ax * top) / area,
	];
}

/** One of the stickers, by their weights. */
function pickSticker(step: StickerStep, read: Reader): string {
	const choices = step.stickers.map(([name, weight]) => ({
		name: read.text(name),
		weight: read.number(weight, 1),
	}));
	const total = choices.reduce((sum, { weight }) => sum + weight, 0);
	let left = read.roll() * total;
	for (const { name, weight } of choices) {
		left -= weight;
		if (left < 0) {
			return name;
		}
	}
	return choices.at(-1)?.name ?? "";
}

function stickerLayer(step: StickerStep, read: Reader): Layer {
	const on = layerOf(step.on, read);
	const path = pathOf(pickSticker(step, read));
	const levels = read.levels(step);
	const move = stickerMove(
		read.point(step.tl),
		read.point(step.tr),
		read.point(step.bl)
	);
	return path && move ? { kind: "sticker", levels, move, on, path } : on;
}

/** Group numbers are 16 apart in the picture and in the recipes. */
const GROUP_STEP = 16;

function layerOf(step: Step, read: Reader): Layer {
	const all = (steps: Step[]) => steps.map((part) => layerOf(part, read));
	if ("mul" in step) {
		return { kind: "mul", parts: all(step.mul) };
	}
	if ("add" in step) {
		return { kind: "add", parts: all(step.add) };
	}
	if ("lerp" in step) {
		return { kind: "lerp", parts: all(step.lerp) };
	}
	if ("groups" in step) {
		const pick = step.pick
			.map((value) => Math.round(read.number(value, 0) / GROUP_STEP))
			.filter((group) => group > 0);
		return { kind: "groups", path: pathOf(read.text(step.groups)), pick };
	}
	if ("stickers" in step) {
		return stickerLayer(step, read);
	}
	const own = read.text(read.team === "blu" ? step.blu : step.red);
	return {
		kind: "picture",
		levels: read.levels(step),
		move: moveOf(step, read),
		path: pathOf(own || read.text(step.tex)),
	};
}

/** The number the recipes name a stock weapon by: that of the copy TF2 can
 * paint, where the class starts with another (the Scattergun is 13 and 200). */
const PAINTED_COPY: Readonly<Record<number, number>> = {
	4: 194,
	7: 197,
	9: 199,
	10: 199,
	11: 199,
	12: 199,
	13: 200,
	14: 201,
	15: 202,
	16: 203,
	18: 205,
	19: 206,
	20: 207,
	21: 208,
	22: 209,
	23: 209,
	24: 210,
	29: 211,
};

/** The layers of a painted weapon; null when the paint does not go on it. */
export function paintLayers(
	paint: WeaponPaint,
	{ kit, weapon, wear }: PaintPick,
	team: TeamId
): Layer | null {
	const own = paint.weapons[String(PAINTED_COPY[weapon] ?? weapon)];
	const worn = own?.wears[Math.min(wear, own.wears.length) - 1];
	const tree = worn && paint.trees[worn.tree];
	if (!(own && tree)) {
		return null;
	}
	const vars = { ...paint.vars, ...own.vars, ...worn.vars };
	return layerOf(tree, new Reader(vars, team, dice(kit)));
}

/** The pictures the layers read. */
export function paintPictures(layer: Layer): string[] {
	const found = new Set<string>();
	const note = (at: Layer) => {
		if ("parts" in at) {
			at.parts.forEach(note);
			return;
		}
		if (at.path) {
			found.add(at.path);
		}
		if (at.kind === "sticker") {
			note(at.on);
		}
	};
	note(layer);
	return [...found];
}
