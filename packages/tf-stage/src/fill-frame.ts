// Where the camera stands so that a figure fills a square picture (the tiles of
// the poses, pose-stage.ts): level, straight in front, as near as everything
// he gets to allows, and he is seen from the side that shows him best.
// Plain numbers, no three.js.

import type { Vec3 } from "./camera";

/** The room left at the edges of the picture. */
const FILL = 0.96;

/** How far a figure may turn from his face to show more of a pose (radians). */
const TURNS: readonly number[] = [-1, -0.7, -0.2, 0, 0.42, 0.7, 1];
/** What a radian away from the usual view costs, of a picture filled. */
const TURN_COST = 0.15;

/** The points as they stand once he is turned by `yaw`. */
const turned = (points: readonly Vec3[], yaw: number): Vec3[] => {
	const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
	return points.map(([x, y, z]) => [x * cos + z * sin, y, z * cos - x * sin]);
};

/** One way across the picture: where its middle is and how far away the
 * camera has to be for the points to fit. `slope` is half the picture's size
 * over the distance. */
function fit(
	points: readonly Vec3[],
	along: 0 | 1,
	slope: number
): { distance: number; middle: number } {
	let more = Number.NEGATIVE_INFINITY;
	let less = Number.NEGATIVE_INFINITY;
	for (const point of points) {
		const near = slope * point[2];
		more = Math.max(more, point[along] + near);
		less = Math.max(less, near - point[along]);
	}
	return { distance: (more + less) / (2 * slope), middle: (more - less) / 2 };
}

/** The camera's place for points turned by `yaw`, in a square picture with
 * this vertical field of view (degrees); it looks straight ahead (-z). Null
 * without points. */
export function fillFrame(
	points: readonly Vec3[],
	yaw: number,
	fov: number
): Vec3 | null {
	if (points.length === 0) {
		return null;
	}
	const at = turned(points, yaw);
	const slope = Math.tan((fov * Math.PI) / 360) * FILL;
	const across = fit(at, 0, slope);
	const upright = fit(at, 1, slope);
	return [
		across.middle,
		upright.middle,
		Math.max(across.distance, upright.distance),
	];
}

/**
 * The turn that shows the most of him: a pose wider seen from another side
 * than the `usual` one is seen from there, unless the gain is small. Wider
 * than he is tall gains nothing: the picture is a square.
 */
export function bestYaw(points: readonly Vec3[], usual: number): number {
	let best = usual;
	let most = Number.NEGATIVE_INFINITY;
	for (const yaw of [usual, ...TURNS]) {
		const at = turned(points, yaw);
		const [across, upright] = ([0, 1] as const).map((along) => {
			const places = at.map((point) => point[along]);
			return Math.max(...places) - Math.min(...places);
		}) as [number, number];
		const filled = Math.min(across / upright, 1);
		const score = filled - Math.abs(yaw - usual) * TURN_COST;
		if (score > most) {
			most = score;
			best = yaw;
		}
	}
	return best;
}
