// The camera of the one-merc stage on its way from one frame to the next: a
// taunt that needs more room is seen from further back, and the camera goes
// there and back in one move, not a cut.

import type { Vec3 } from "./camera";
import type { MercFrame } from "./merc-frame";

/** Seconds from one frame to the next. */
const TRIP = 0.6;

export interface FrameGlide {
	/** Where the camera is now, on its way to `to`; `to` itself once there. */
	frame: (to: MercFrame) => MercFrame;
	/** Sets off from this frame; there at once when holding still. */
	start: (from: MercFrame) => void;
	/** Moves on; answers whether the camera moved. */
	step: (delta: number) => boolean;
}

export function createFrameGlide(still: boolean): FrameGlide {
	let from: MercFrame | null = null;
	let at = 0;
	return {
		frame(to) {
			if (!from) {
				return to;
			}
			// Eased at both ends.
			const part = at * at * (3 - 2 * at);
			const between = (a: Vec3, b: Vec3): Vec3 => [
				a[0] + (b[0] - a[0]) * part,
				a[1] + (b[1] - a[1]) * part,
				a[2] + (b[2] - a[2]) * part,
			];
			return {
				position: between(from.position, to.position),
				target: between(from.target, to.target),
			};
		},
		start(frame) {
			if (!still) {
				from = frame;
				at = 0;
			}
		},
		step(delta) {
			if (!from) {
				return false;
			}
			at += delta / TRIP;
			if (at >= 1) {
				from = null;
			}
			return true;
		},
	};
}
