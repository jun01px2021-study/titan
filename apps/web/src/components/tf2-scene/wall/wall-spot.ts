// Which wall of a map a spray goes on: the pick among the walls that rays
// from one spot reach. Pure, so it needs no three.js; wall-world.ts casts the
// rays. Metres, y up.

export type Vec = readonly [x: number, y: number, z: number];

export interface WallHit {
	/** How far the wall is from where the ray started. */
	distance: number;
	/** The way the wall faces, one long. */
	normal: Vec;
	point: Vec;
}

/** Rays cast round the spot. */
export const WALL_RAYS = 48;
/** The camera stands this far from the wall. */
export const VIEW_DISTANCE = 2.6;
/** A step to the side, so you see the picture is on a wall. */
const SIDE_STEP = 0.7;
/** The camera looks from a little over the middle of the picture. */
const OVER = 0.1;
/** A wall leans less than this (its normal's y). */
const UPRIGHT = 0.08;
/** The distance that shows the most ground and is still close. */
const LIKED_DISTANCE = 6;
/** Nearer than this the camera would stand behind the spot. */
const NEAREST = VIEW_DISTANCE + 0.5;

/** The directions to look in, level, all round. */
export const wallDirections = (count = WALL_RAYS): Vec[] =>
	Array.from({ length: count }, (_, i) => {
		const angle = (i / count) * Math.PI * 2;
		return [Math.cos(angle), 0, Math.sin(angle)];
	});

/** The upright walls, the ones to try first at the front. */
export const wallsToTry = (hits: readonly WallHit[]): WallHit[] =>
	hits
		.filter(
			({ distance, normal }) =>
				Math.abs(normal[1]) <= UPRIGHT && distance >= NEAREST
		)
		.sort(
			(a, b) =>
				Math.abs(a.distance - LIKED_DISTANCE) -
				Math.abs(b.distance - LIKED_DISTANCE)
		);

/** The level direction along a wall, to the right as you look at it. */
export function alongWall([x, , z]: Vec): Vec {
	const length = Math.hypot(x, z) || 1;
	return [z / length, 0, -x / length];
}

/** The four corners of a square on the wall, for checking it is flat there. */
export function squareOn(hit: WallHit, side: number): Vec[] {
	const [rx, , rz] = alongWall(hit.normal);
	const half = side / 2;
	const [x, y, z] = hit.point;
	return [
		[-half, -half],
		[half, -half],
		[-half, half],
		[half, half],
	].map(([across = 0, up = 0]) => [x + rx * across, y + up, z + rz * across]);
}

/** Where the camera stands to look at the wall. */
export function viewFrom({ normal, point }: WallHit): Vec {
	const [nx, , nz] = normal;
	const [ax, , az] = alongWall(normal);
	const [x, y, z] = point;
	return [
		x + nx * VIEW_DISTANCE + ax * SIDE_STEP,
		y + OVER,
		z + nz * VIEW_DISTANCE + az * SIDE_STEP,
	];
}

/** The wall with the most of its picture in sight; the first of equals, and
 * the first one that shows `whole` ends the search. */
export function bestSeen(
	walls: Iterable<WallHit>,
	seen: (wall: WallHit) => number,
	whole: number
): WallHit | null {
	let best: WallHit | null = null;
	let most = -1;
	for (const wall of walls) {
		const count = seen(wall);
		if (count > most) {
			best = wall;
			most = count;
		}
		if (count >= whole) {
			break;
		}
	}
	return best;
}
