import type { MeshPhysicalMaterial, Texture } from "three";

import type { CoinTeam } from "./coin-teams";

/** Gold finish (body colour, field and mark roughness, the dark mark). */
export const GOLD: {
	color: number;
	emboss: number;
	fieldRoughness: number;
	markRoughness: number;
	markTone: number;
	rimRoughness: number;
};
/** The lucky coin's green enamel. */
export const ENAMEL: {
	color: number;
	gloss: number;
	markRoughness: number;
	rgb: [number, number, number];
	roughness: number;
};
/** The coinflip coin's enamels, one per team. */
export const TEAM_ENAMEL: Record<CoinTeam, typeof ENAMEL>;

/** Draws a mark in white, centred in a `size` square, widened by `grow`. */
export type DrawMark = (
	ctx: CanvasRenderingContext2D,
	size: number,
	grow: number
) => void;

/** The gold of a coin that reflects `studio` (else the scene's own map). */
export function goldLook(studio?: Texture | null): {
	color: number;
	envMap: Texture | null;
	envMapIntensity: number;
	metalness: number;
};

/** Traces the fine line inside a face's edge in a `size` square (to stroke). */
export type TraceLine = (ctx: CanvasRenderingContext2D, size: number) => void;

/** Runs a build made of steps to its end and returns what it built. */
export function finish<T>(steps: Generator<unknown, T, unknown>): T;

/**
 * One face: the mark struck in gold, plain or on `enamel`, with a fine line
 * inside its edge (a ring, unless `traceLine` traces another path). In
 * steps: `finish` runs them all, or run them in idle time.
 */
export function faceMaterialSteps(
	mapSize: number,
	drawMark: DrawMark,
	enamel: typeof ENAMEL | null,
	gold: ReturnType<typeof goldLook>,
	traceLine?: TraceLine
): Generator<undefined, MeshPhysicalMaterial, unknown>;
