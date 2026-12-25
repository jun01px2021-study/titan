/**
 * Smissmas Sleigh Run: what draws the game. The 3D town (sleigh-3d-world.ts)
 * and the flat one (sleigh-flat.ts) both show the same game, frame by frame.
 */
import type { SleighEvent, SleighGame } from "@hype/contracts/sleigh-state";

/** One frame. */
export interface SleighShot {
	/** Seconds since the last frame. */
	dt: number;
	/** Seconds since the run was over; 0 while it is flown. */
	ended: number;
	/** What happened since the last frame. */
	events: readonly SleighEvent[];
	game: SleighGame;
	/** Seconds since the game's last tick: the picture is that much ahead. */
	since: number;
}

export interface SleighPainter {
	dispose: () => void;
	/** Fits the picture into a box of this size, CSS px. */
	frame: (width: number, height: number) => void;
	paint: (shot: SleighShot) => void;
}

/** Under the tree the presents that are left fly over to it, one by one: how
 * many have left the sleigh. */
export const GIFT_EVERY = 0.11;
export const giftsFlown = ({ ended, game }: SleighShot): number =>
	game.finished ? Math.min(game.presents, Math.ceil(ended / GIFT_EVERY)) : 0;

/** Where the sleigh is in this picture. */
export function spotOf({ ended, game, since }: SleighShot) {
	const flown = Math.min(ended, 6);
	const { speed, vx, vy, x, y, z } = game;
	if (ended === 0) {
		return { x: x + vx * since, y: y + vy * since, z: z + speed * since };
	}
	if (game.finished) {
		// Round the tree and up into the night.
		const k = Math.min(1, flown / 3.2);
		return {
			x: x + Math.sin(k * 1.5) * 9,
			y: y + k * k * 15,
			z: z + 14 * (1 - (1 - k) * (1 - k)),
		};
	}
	// Down between the roofs.
	return {
		x: x + vx * flown * 0.3,
		y: y - flown * flown * 5,
		z: z + speed * flown * Math.max(0.35, 1 - flown * 0.25),
	};
}
