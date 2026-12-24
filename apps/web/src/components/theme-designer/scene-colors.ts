// Four sets of colors for the scene a member picked (#1783): the two strongest
// hues of its picture, laid out four ways. The picture is read small, once.
import {
	READY_SCENES,
	readyScenePath,
	type ThemeBlend,
	type ThemeLook,
	type ThemePalette,
	type ThemeScene,
} from "@hype/contracts/theme-look";
import { readablePalette } from "@hype/contracts/theme-readable";
import { sceneThumbPath } from "@hype/contracts/theme-scenery";
import { parseHex, rgbToHsv } from "@hype/ui/lib/color";

import { flairSlug } from "@/components/flair/flair-model";

import { type ColorSet, hslHex } from "./design-model";

export interface NamedSet extends ColorSet {
	name: string;
}

/** A hue from 0 to 360, and how colorful it is from 0 to 1. */
export interface Hue {
	hue: number;
	strength: number;
}
export type HuePair = readonly [Hue, Hue];

const BUCKETS = 24;
const BUCKET_SIZE = 360 / BUCKETS;
/** Two hues closer than this look like one. */
const APART = 50;
/** The second hue of a picture that has only one. */
const TURN = 150;
/** The site's blue, for a picture without any color. */
const GREY: HuePair = [
	{ hue: 200, strength: 0.12 },
	{ hue: 200, strength: 1 },
];

const distance = (a: number, b: number): number => {
	const turn = Math.abs(a - b) % 360;
	return Math.min(turn, 360 - turn);
};

/** The two strongest hues among RGBA pixels, far enough apart to tell. */
export function huesOf(pixels: ArrayLike<number>): HuePair {
	const weights = new Array<number>(BUCKETS).fill(0);
	for (let i = 0; i + 3 < pixels.length; i += 4) {
		const { h, s, v } = rgbToHsv({
			a: 1,
			b: pixels[i + 2] ?? 0,
			g: pixels[i + 1] ?? 0,
			r: pixels[i] ?? 0,
		});
		const bucket = Math.floor(h / BUCKET_SIZE) % BUCKETS;
		weights[bucket] = (weights[bucket] ?? 0) + (s / 100) * (v / 100);
	}
	const ranked = weights
		.map((weight, i) => ({ hue: (i + 0.5) * BUCKET_SIZE, weight }))
		.sort((a, b) => b.weight - a.weight);
	const [first] = ranked;
	const count = pixels.length / 4;
	if (!first || count === 0 || first.weight / count < 0.01) {
		return GREY;
	}
	const second = ranked.find(
		({ hue, weight }) =>
			distance(hue, first.hue) >= APART && weight > first.weight * 0.08
	);
	return [
		{ hue: first.hue, strength: 1 },
		{ hue: second?.hue ?? (first.hue + TURN) % 360, strength: 1 },
	];
}

/** The hues of a few "#rrggbb" colors, as if they were a picture. */
export const huesOfColors = (colors: readonly string[]): HuePair =>
	huesOf(
		colors.flatMap((hex) => {
			const color = parseHex(hex);
			return color ? [color.r, color.g, color.b, 255] : [];
		})
	);

/** Light and dark colors on the hue of `ground`, with buttons in `button`. */
function setOf(ground: Hue, button: Hue): ColorSet {
	const on = (saturation: number, light: number) =>
		hslHex(ground.hue, saturation * ground.strength, light);
	const accent = (saturation: number, light: number) =>
		hslHex(button.hue, saturation * button.strength, light);
	const day: ThemePalette = {
		button: accent(62, 34),
		card: on(38, 92),
		page: on(42, 97),
		text: on(26, 13),
	};
	const night: ThemePalette = {
		button: accent(74, 70),
		card: on(28, 15),
		page: on(32, 8),
		text: on(24, 94),
	};
	return {
		day: readablePalette(day, "day").palette,
		night: readablePalette(night, "night").palette,
	};
}

/** The four sets offered for a pair of hues. */
export function colorSets([one, two]: HuePair): NamedSet[] {
	const calm: Hue = { ...one, strength: 0.14 };
	return [
		{ ...setOf(one, one), name: "Matching" },
		{ ...setOf(one, two), name: "Contrast" },
		{ ...setOf(two, one), name: "Turned around" },
		{ ...setOf(calm, one), name: "Calm" },
	];
}

/** The picture of a scene to read, or null for a blend. */
export function scenePicture(scene: ThemeScene): string | null {
	if (scene.kind === "picture") {
		return scene.url;
	}
	if (scene.kind === "theme") {
		return `/themes/${flairSlug(scene.theme)}/day-phone.webp`;
	}
	if (scene.kind === "drawn") {
		return sceneThumbPath(scene.id, "day");
	}
	const ready =
		scene.kind === "ready"
			? READY_SCENES.find(({ id }) => id === scene.id)
			: undefined;
	return ready ? readyScenePath(ready, "phone") : null;
}

const SAMPLE = 24;
const PATIENCE_MS = 5000;

/** The hues of what `source` draws, or null when it may not be read. */
function sample(source: CanvasImageSource): HuePair | null {
	const canvas = document.createElement("canvas");
	canvas.width = SAMPLE;
	canvas.height = SAMPLE;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context) {
		return null;
	}
	try {
		context.drawImage(source, 0, 0, SAMPLE, SAMPLE);
		return huesOf(context.getImageData(0, 0, SAMPLE, SAMPLE).data);
	} catch {
		// A picture from another address that does not allow it.
		return null;
	}
}

/** Hues of the member's own pictures, read from the file they picked. */
const uploads = new Map<string, HuePair>();

/** Reads the hues of a picture before it is sent away. */
export async function rememberPicture(url: string, file: Blob): Promise<void> {
	try {
		const bitmap = await createImageBitmap(file);
		const hues = sample(bitmap);
		bitmap.close();
		if (hues) {
			uploads.set(url, hues);
		}
	} catch {
		// Not a picture this browser can open: the colors stay as they are.
	}
}

function loadHues(url: string): Promise<HuePair | null> {
	return new Promise((resolve) => {
		const image = new Image();
		const timer = setTimeout(() => resolve(null), PATIENCE_MS);
		const done = (hues: HuePair | null) => {
			clearTimeout(timer);
			resolve(hues);
		};
		image.crossOrigin = "anonymous";
		image.onload = () => done(sample(image));
		image.onerror = () => done(null);
		image.src = url;
	});
}

/** The colors of a blend, in their order. */
export const blendColors = ({ from, mid = [], to }: ThemeBlend): string[] => [
	from,
	...mid,
	to,
];

/**
 * The hues of a scene. A blend is read from its own colors. A picture that
 * cannot be read gives the hues of `colors`, the ones the look has now.
 */
export async function sceneHues(
	scene: ThemeScene,
	colors: Pick<ThemeLook, "day">
): Promise<HuePair> {
	if (scene.kind === "blend") {
		return huesOfColors([
			...blendColors(scene.day),
			...blendColors(scene.night),
		]);
	}
	const url = scenePicture(scene);
	const hues = url ? (uploads.get(url) ?? (await loadHues(url))) : null;
	return hues ?? huesOfColors([colors.day.page, colors.day.button]);
}
