// The camera of the one-merc stage going in on his face and chest, and back
// out to all of him. Only how far in it is; merc-frame.ts (closerFrame) says
// where that puts the camera.

/** Seconds from all of him to the close-up. */
const TRIP = 0.35;

export interface CloseUp {
	/** How far in the camera is: 0 shows all of him, 1 is the close-up. */
	near: () => number;
	/** Goes in, or back out; at once when holding still. */
	set: (close: boolean) => void;
	/** Moves on; answers whether the camera moved. */
	step: (delta: number) => boolean;
}

export function createCloseUp(still: boolean): CloseUp {
	let at = 0;
	let to = 0;
	return {
		// Eased at both ends.
		near: () => at * at * (3 - 2 * at),
		set(close) {
			to = close ? 1 : 0;
			if (still) {
				at = to;
			}
		},
		step(delta) {
			if (at === to) {
				return false;
			}
			const move = delta / TRIP;
			at = to > at ? Math.min(to, at + move) : Math.max(to, at - move);
			return true;
		},
	};
}
