// Where the one-merc stage's camera stands. Far enough back that the
// tallest class fits (and a Heavy's minigun or a Sniper's rifle in a narrow
// canvas), then one of two framings:
// - the loadout's: the camera a little over his middle, looking down a
//   touch, so his feet sit some way above the bottom of the canvas;
// - grounded: a level camera at the height that puts the front of his soles
//   (soleReach) on the bottom edge of the canvas. The stage stands every
//   merc with his soles on the floor (merc-build.ts), so a page that stands
//   the canvas on something (a podium block) has his feet on it, whatever
//   his class, pose, weapon or the canvas size. Not the front of a shadow:
//   that sat his feet a few pixels up, at the back of the block's top.
// A taunt that gets out of the loadout's framing is seen from as far back as
// it needs (reachFrame).
// Plain numbers, no three.js.

import type { Vec3 } from "./camera";

export interface MercFrameInput {
	/** The canvas's width over its height. */
	aspect: number;
	/** Vertical field of view, in degrees. */
	fov: number;
	/**
	 * Grounded framing: how far his soles reach toward the camera from the
	 * point under his hips (soleReach), in world units. Left out: the
	 * loadout's framing.
	 */
	ground?: { reach: number };
	/** The height the view holds: the tallest class with room over his hat. */
	height: number;
	/** How wide he reaches across (his weapon); 0 before he is in. */
	width: number;
}

export interface MercFrame {
	position: Vec3;
	target: Vec3;
}

/** How far a sole reaches past its toe bone, over his height. */
const SOLE_TIP = 0.05;

/**
 * How far his soles reach out from the point under his hips, whichever way
 * he turns: the farthest foot or toe bone across the floor, plus the bit of
 * sole past it. A grounded frame puts that far edge on the bottom of the
 * canvas, so the soles touch it. Null without foot bones.
 */
export function soleReach(
	feet: readonly Vec3[],
	height: number
): number | null {
	if (feet.length === 0) {
		return null;
	}
	let far = 0;
	for (const [x, , z] of feet) {
		far = Math.max(far, Math.hypot(x, z));
	}
	return far + height * SOLE_TIP;
}

/** Where his feet stand on the floor, for the shadow under them. */
export interface FloorSpot {
	/** The shadow's size, left to right and back to front. */
	across: number;
	deep: number;
	/** Its middle, from the point under his hips. */
	x: number;
	z: number;
}

/** How far the shadow goes past his feet in all, over his height: it fades
 * out toward its edge, so it has to be wider than the soles. */
const SHADOW_ROOM = 0.36;

/**
 * The spot under both his feet, in the space they are given in. A merc who
 * steps forward stands with one foot well in front of his hips; a shadow
 * under the hips leaves that foot in the air. Null without foot bones.
 */
export function floorSpot(
	feet: readonly Vec3[],
	height: number
): FloorSpot | null {
	if (feet.length === 0) {
		return null;
	}
	const xs = feet.map(([x]) => x);
	const zs = feet.map(([, , z]) => z);
	const [left, right] = [Math.min(...xs), Math.max(...xs)];
	const [back, front] = [Math.min(...zs), Math.max(...zs)];
	const room = height * SHADOW_ROOM;
	return {
		across: right - left + room,
		deep: front - back + room,
		x: (left + right) / 2,
		z: (back + front) / 2,
	};
}

/** The close-up over his height: its bottom and top edge, and what it shows
 * of him across. */
const CLOSE_LOW = 0.51;
const CLOSE_HIGH = 1.15;
const CLOSE_ACROSS = 0.5;
/** The room it leaves over a hat that is taller than that. */
const HAT_ROOM = 0.05;

/**
 * The frame on its way in to his face and chest: `near` 0 is the frame
 * itself, 1 the close-up, level with his chin and with room over his hat.
 * Never further away than the frame.
 */
export function closerFrame(
	{ position, target }: MercFrame,
	{
		aspect,
		crown = 0,
		fov,
		height,
		near,
	}: {
		aspect: number;
		/** The top of what he wears, in world units. */
		crown?: number;
		fov: number;
		/** How tall he himself stands, in world units. */
		height: number;
		near: number;
	}
): MercFrame {
	const tall = Math.tan((fov * Math.PI) / 360);
	const [, eye, distance] = position;
	const low = height * CLOSE_LOW;
	const high = Math.max(height * CLOSE_HIGH, crown + height * HAT_ROOM);
	const close = Math.min(
		distance,
		Math.max(high - low, (height * CLOSE_ACROSS) / aspect) / 2 / tall
	);
	const middle = (low + high) / 2;
	const toward = (from: number, to: number) => from + (to - from) * near;
	return {
		position: [0, toward(eye, middle), toward(distance, close)],
		target: [0, toward(target[1], middle), 0],
	};
}

export function mercFrame({
	aspect,
	fov,
	ground,
	height,
	width,
}: MercFrameInput): MercFrame {
	const tall = Math.tan((fov * Math.PI) / 360);
	let distance = (height * 0.62) / tall;
	if (width > 0 && aspect > 0) {
		// Wide enough for his weapon, with a little room either side.
		distance = Math.max(
			distance,
			(width * 0.5) / (tall * aspect) + width * 0.3
		);
	}
	if (!ground) {
		return {
			position: [0, height * 0.55, distance],
			target: [0, height * 0.5, 0],
		};
	}
	// Looking level, a floor point `reach` nearer than him shows `eye` below
	// the middle at that depth, which is the bottom edge when
	// eye = (distance - reach) * tan(fov / 2).
	const reach = Math.min(Math.max(ground.reach, 0), distance * 0.5);
	const eye = (distance - reach) * tall;
	return { position: [0, eye, distance], target: [0, eye, 0] };
}

/** How much of the canvas a reach may take, middle to edge. */
const REACH_ROOM = 0.97;
/** The furthest back a reach takes the camera, over where it stood: past
 * it he would be too small to see. */
const FURTHEST = 2.5;
/** Halvings to the nearest frame that fits: well under a pixel. */
const HALVINGS = 16;

/** How far out from the middle of the canvas the farthest point shows, 1 at
 * the edge: across, and up or down. */
function shownReach(
	{ position, target }: MercFrame,
	points: readonly Vec3[],
	aspect: number,
	tall: number
): { across: number; upright: number } {
	const [, eye, distance] = position;
	const length = Math.hypot(target[1] - eye, distance);
	const tilt = (target[1] - eye) / length;
	const level = distance / length;
	let across = 0;
	let upright = 0;
	for (const [x, y, z] of points) {
		const depth = (y - eye) * tilt + (distance - z) * level;
		if (depth <= 0) {
			// Beside or behind the camera.
			across = Number.POSITIVE_INFINITY;
			return { across, upright: across };
		}
		const up = (y - eye) * level - (distance - z) * tilt;
		across = Math.max(across, Math.abs(x) / (depth * tall * aspect));
		upright = Math.max(upright, Math.abs(up) / (depth * tall));
	}
	return { across, upright };
}

/** The least from 1 to FURTHEST that passes. */
function leastBack(fits: (back: number) => boolean): number {
	if (fits(1)) {
		return 1;
	}
	let [near, far] = [1, FURTHEST];
	for (let i = 0; i < HALVINGS; i += 1) {
		const middle = (near + far) / 2;
		if (fits(middle)) {
			far = middle;
		} else {
			near = middle;
		}
	}
	return far;
}

/**
 * The loadout's frame (mercFrame) for a merc who gets out to `points` over a
 * clip (clip-reach.ts), in the space he stands in, turned by `yaw`: the frame
 * itself when they all show in it, else only as far back as they need. Room
 * over his head comes with a higher view, so his feet stay near the bottom.
 */
export function reachFrame(
	input: Omit<MercFrameInput, "ground">,
	points: readonly Vec3[],
	yaw: number
): MercFrame {
	const { aspect, fov, height } = input;
	const tall = Math.tan((fov * Math.PI) / 360);
	const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
	const turned = points.map(
		([x, y, z]): Vec3 => [x * cos + z * sin, y, z * cos - x * sin]
	);
	const shown = (frame: MercFrame) => shownReach(frame, turned, aspect, tall);
	const higher = (back: number) =>
		mercFrame({ ...input, height: height * back });
	const { position, target } = higher(
		leastBack((back) => shown(higher(back)).upright <= REACH_ROOM)
	);
	const further = (back: number): MercFrame => ({
		position: [0, position[1], position[2] * back],
		target,
	});
	return further(
		leastBack((back) => shown(further(back)).across <= REACH_ROOM)
	);
}
