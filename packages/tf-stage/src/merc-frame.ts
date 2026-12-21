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
