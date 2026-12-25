/**
 * Farm defence in 3D: where things stand, how the camera is fitted to the
 * field and how the page's tiles are laid over it. Plain numbers, without
 * three.js, so tests can read it.
 *
 * Field space, in metres: x from the barn (0) to the robots' way in, y up, z
 * towards the camera (lane 1 is the farthest).
 */
import { DEFENCE } from "@hype/contracts/farm-defence-rules";

export type Vec = readonly [number, number, number];

/** One tile of the field: along the lane and across it. */
export const TILE = { deep: 1.5, wide: 1.25 } as const;

export const FIELD = {
	deep: DEFENCE.lanes * TILE.deep,
	wide: DEFENCE.tiles * TILE.wide,
} as const;

/** Where `x` units from the barn is. */
export const xAt = (x: number): number => (x / DEFENCE.tile) * TILE.wide;

/** The middle of a lane. */
export const zAt = (lane: number): number => (lane + 0.5) * TILE.deep;

/** How the camera looks at the field, for a wide screen and a phone's. */
export interface FieldShot {
	/** The canvas's width over its height. */
	aspect: number;
	/** What has to be in the picture: its corners, least and most. */
	box: { most: Vec; least: Vec };
	/** Field of view, degrees (vertical). */
	fov: number;
	/** How far the camera looks down, degrees. */
	pitch: number;
}

export const SHOTS: Readonly<Record<"desk" | "phone", FieldShot>> = {
	desk: {
		aspect: 1.9,
		box: { least: [-1.9, 0, -0.6], most: [11.9, 0.9, 7.7] },
		fov: 30,
		pitch: 48,
	},
	phone: {
		aspect: 1.3,
		box: { least: [-1, 0, -0.3], most: [11.3, 0.5, 7.6] },
		fov: 22,
		pitch: 60,
	},
};

const DEG = Math.PI / 180;

/** The eight corners of a box. */
const corners = ({ least, most }: FieldShot["box"]): Vec[] =>
	[0, 1, 2, 3, 4, 5, 6, 7].map((n) => [
		n % 2 === 0 ? least[0] : most[0],
		n % 4 < 2 ? least[1] : most[1],
		n < 4 ? least[2] : most[2],
	]);

/** How far back and how far to the side the camera stands so every point is
 * in the picture: `points` are [to the side, forward], `reach` the tangent of
 * half the field of view. */
function fitAxis(
	points: readonly (readonly [number, number])[],
	reach: number
) {
	const most = Math.max(...points.map(([side, far]) => side - reach * far));
	const least = Math.min(...points.map(([side, far]) => side + reach * far));
	return { away: (most - least) / (2 * reach), side: (most + least) / 2 };
}

/**
 * Where the camera stands for a shot on a canvas of this width over height,
 * and the way it looks (downwards, straight along the lanes' side).
 */
export function fitCamera(
	{ box, fov, pitch }: FieldShot,
	aspect: number
): { at: Vec; way: Vec } {
	const sin = Math.sin(pitch * DEG);
	const cos = Math.cos(pitch * DEG);
	const tall = Math.tan((fov / 2) * DEG);
	const points = corners(box);
	// The camera's right is x, its up [0, cos, -sin], its way [0, -sin, -cos].
	const far = ([, y, z]: Vec) => -y * sin - z * cos;
	const across = fitAxis(
		points.map((at) => [at[0], far(at)]),
		tall * aspect
	);
	const upright = fitAxis(
		points.map((at) => [at[1] * cos - at[2] * sin, far(at)]),
		tall
	);
	const away = Math.max(across.away, upright.away);
	return {
		at: [
			across.side,
			upright.side * cos + away * sin,
			-upright.side * sin + away * cos,
		],
		way: [0, -sin, -cos],
	};
}

/** How many CSS px a metre in the middle of the field measures on a canvas of
 * this height, seen from `at`. */
export function metrePixels(
	{ fov, pitch }: FieldShot,
	[, y, z]: Vec,
	height: number
): number {
	const far =
		y * Math.sin(pitch * DEG) + (z - FIELD.deep / 2) * Math.cos(pitch * DEG);
	return height / (2 * Math.tan((fov / 2) * DEG) * far);
}

/** The size the page lays the tiles out in before they are put on the field,
 * CSS px: a tile's own shape. */
export const TILE_LAYER = {
	height: DEFENCE.lanes * 120,
	width: DEFENCE.tiles * 100,
} as const;

/**
 * The CSS transform that lays the page's tiles on the ground of the field.
 * `clip` is the matrix from field space to the screen's clip space (projection
 * times view times the field's own), column by column as three.js keeps it, and
 * `width` by `height` the canvas in CSS px.
 */
export function groundTransform(
	clip: ArrayLike<number>,
	width: number,
	height: number
): string {
	const column = (at: number, scale: number) => {
		const x = (clip[at] ?? 0) * scale;
		const y = (clip[at + 1] ?? 0) * scale;
		const w = (clip[at + 3] ?? 0) * scale;
		return [((x + w) * width) / 2, ((w - y) * height) / 2, w] as const;
	};
	const across = column(0, FIELD.wide / TILE_LAYER.width);
	const down = column(8, FIELD.deep / TILE_LAYER.height);
	const start = column(12, 1);
	// Divided by the last number, so the figures stay small.
	const by = start[2] || 1;
	const cells = [
		...[across[0], across[1], 0, across[2]],
		...[down[0], down[1], 0, down[2]],
		...[0, 0, 1, 0],
		...[start[0], start[1], 0, start[2]],
	].map((value, index) => (index === 10 ? 1 : value / by));
	return `matrix3d(${cells.map((value) => Number(value.toPrecision(9))).join(",")})`;
}
