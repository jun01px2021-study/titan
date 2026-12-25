import type { Group, Texture, WebGLRenderer } from "three";

import type { CoinTeam } from "./coin-teams";

export { ENAMEL, GOLD, TEAM_ENAMEL } from "./coin-face";
export { buildTicket, TICKET_ENAMEL } from "./coin-ticket";

/** The currencies the stage can draw. */
export type CoinKind = "credits" | "luckycoins" | "gems" | "tickets";
export const KINDS: CoinKind[];
/** The coinflip coin, which the stage draws too (it is not a currency). */
export const FLIP: "flip";
/** Everything the stage can draw. */
export type StageKind = CoinKind | typeof FLIP;

/** Rest pose: a three-quarter turn that shows the edge. */
export const REST_YAW: number;
export const REST_TILT: number;
/** Facets around the gem. */
export const GEM_FACETS: number;

/** Per kind: rest yaw and tilt, and how far one sprite loop turns. */
export const POSES: Record<
	StageKind,
	{ span: number; tilt: number; yaw: number }
>;

/** The gem's stone. */
export const GEM: { color: number; emissive: number };

/** The lucky coin's clover mark, white, centred in a `size` square. */
export function drawClover(
	ctx: CanvasRenderingContext2D,
	size: number,
	fill?: number,
	grow?: number
): void;

/**
 * The credits coin as a group facing +Z; turn it with rotation.y. `studio`
 * is the environment map it reflects (else the scene's own).
 */
export function buildCoin(mapSize?: number, studio?: Texture | null): Group;
/** The lucky coin as a group facing +Z. */
export function buildLuckyCoin(
	mapSize?: number,
	studio?: Texture | null
): Group;
/** The coinflip coin as a group facing +Z: RED in front, BLU behind. */
export function buildFlipCoin(mapSize?: number, studio?: Texture | null): Group;
/** The gem as an upright group. */
export function buildGem(): Group;

/**
 * One WebGL context that draws the currencies and the coinflip coin into
 * 2D canvases.
 */
export class CoinStage {
	constructor(options?: {
		/** What is on stage first; null builds nothing yet. */
		kind?: StageKind | null;
		mapSize?: number;
		preserve?: boolean;
	});
	readonly canvas: HTMLCanvasElement;
	readonly renderer: WebGLRenderer;
	/** What is on stage. */
	readonly kind: StageKind;
	/** Builds `kind` in short steps, for idle time, without showing it. */
	build(kind: StageKind): Generator<undefined, void, unknown>;
	/** Compiles the shaders of the built `kind`. */
	warm(kind: StageKind): Promise<void>;
	/** Shows `kind` (built the first time it is used). */
	use(kind: StageKind): void;
	/** `yaw` in radians; `sweep` 0..1 runs the sweep light once (else off). */
	pose(yaw: number, sweep?: number, tilt?: number): void;
	/**
	 * The coinflip coin in a toss: `flip` radians head over heels (0 shows
	 * RED, a half turn BLU, the right way up), leaning `yaw` to the side.
	 */
	toss(flip: number, yaw?: number, sweep?: number): void;
	/** `angle` radians past the current currency's rest pose. */
	turn(angle: number, sweep?: number): void;
	/** Makes the WebGL canvas `px` square: room for the largest frame. */
	fit(px: number): void;
	render(px: number): HTMLCanvasElement;
	draw(ctx: CanvasRenderingContext2D, px: number): void;
	/** Copies the last drawn frame (`px` square) into another context. */
	copy(ctx: CanvasRenderingContext2D, px: number): void;
	dispose(): void;
}

/** The still of the current currency, `px` square (supersampled). */
export function renderStill(
	stage: CoinStage,
	px: number,
	yaw?: number,
	sweep?: number
): HTMLCanvasElement;

/**
 * A face of the coinflip coin seen straight on, `px` square and cut to the
 * coin's own edge.
 */
export function renderFace(
	stage: CoinStage,
	px: number,
	team: CoinTeam,
	sweep?: number
): HTMLCanvasElement;

/** One sprite loop of the current currency as a strip of `frames` frames of `px`. */
export function renderSpinStrip(
	stage: CoinStage,
	px: number,
	frames: number
): HTMLCanvasElement;
