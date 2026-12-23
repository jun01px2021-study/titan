// The moves of the live coinflip coin (coin-toss.tsx): the slow turn while a
// lobby waits, the toss, and the rest on the winning side. The CSS coin in
// arcade-coin.css makes the same moves where the coin is not drawn live.
import { coinPose } from "@/components/core/coin/coin-runtime";

import type { Side } from "./types";

/** Length of the toss (`flip-lift` and `flip-spin` in arcade-coin.css). */
export const TOSS_MS = 2000;
/** The coin is back down this far into the toss; then it rocks. */
const TOUCHDOWN = 0.8;
/** Head over heels this many times in the air. */
const TURNS = 5;
/** How far the coin rocks as it settles (radians). */
const ROCK = 0.21;
/** Seconds for one turn while the lobby waits (`flip-idle`). */
const IDLE_SECONDS = 4.5;
/** The waiting coin is tipped a little, so its edge shows as it turns. */
export const IDLE_TILT = 0.16;
/** At rest the coin leans back and to the side, so its edge shows. */
const REST_FLIP = 0.12;
const REST_YAW = 0.3;
/** A light crosses the resting coin right away, then every this many ms... */
const GLINT_EVERY = 5000;
/** ...taking this long. */
const GLINT_MS = 1100;

const TAU = Math.PI * 2;

/** A pose of the coin in a toss (`CoinStage.toss`). */
export interface TossPose {
	/** Radians head over heels: 0 shows RED, a half turn BLU. */
	flip: number;
	/** The sweep light, 0..1 across the face, or -1 for off. */
	sweep: number;
	/** Radians of lean to the side. */
	yaw: number;
}

/** `angle` brought into -π..π. */
function wrap(angle: number): number {
	const a = ((((angle + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
	return a;
}

/** The waiting coin at `now` (ms): its turn and the sweep light. */
export function idlePose(now: number): { sweep: number; yaw: number } {
	const t = Math.max(0, now) / 1000;
	return {
		sweep: coinPose(now).sweep,
		yaw: ((t % IDLE_SECONDS) / IDLE_SECONDS) * TAU,
	};
}

/**
 * Where a toss starts so the coin does not jump: the waiting coin's pose
 * (turned `yaw`) as a toss pose. With RED in front that is the same pose;
 * with BLU in front it is a half flip seen from the other side.
 */
export function tossFrom(yaw: number): { flip: number; yaw: number } {
	const a = wrap(yaw);
	return Math.abs(a) <= Math.PI / 2
		? { flip: IDLE_TILT, yaw: a }
		: { flip: Math.PI + IDLE_TILT, yaw: wrap(Math.PI - a) };
}

/** Where a replay starts: the coin as it lies on `side`. */
export function tossFromRest(side: Side): { flip: number; yaw: number } {
	const { flip, yaw } = restPose(side);
	return { flip, yaw };
}

/** The coin lying on `side`, `sinceMs` after it came to rest. */
export function restPose(side: Side, sinceMs = 0): TossPose {
	const glint = (Math.max(0, sinceMs) % GLINT_EVERY) / GLINT_MS;
	return {
		flip: side === 2 ? Math.PI + REST_FLIP : REST_FLIP,
		sweep: glint <= 1 ? glint : -1,
		yaw: side === 2 ? -REST_YAW : REST_YAW,
	};
}

/**
 * The toss at `t` (0..1 of TOSS_MS) from `from` to rest on `side`: TURNS
 * turns in the air, slowing, flat on the winning side as it touches down,
 * then a rock that dies away.
 */
export function tossPose(
	t: number,
	from: { flip: number; yaw: number },
	side: Side
): TossPose {
	const rest = restPose(side);
	const at = Math.min(1, Math.max(0, t));
	// The winning face, TURNS turns on, whichever way round is nearest.
	const turns = Math.round((from.flip + TURNS * TAU - rest.flip) / TAU);
	const end = rest.flip + turns * TAU;
	const air = 1 - (1 - Math.min(1, at / TOUCHDOWN)) ** 1.7;
	let rock = 0;
	if (at > TOUCHDOWN) {
		const u = (at - TOUCHDOWN) / (1 - TOUCHDOWN);
		rock = ROCK * Math.sin(u * Math.PI * 2.5) * (1 - u) ** 1.5;
	}
	// The lean eases over in the first half of the flight.
	const lean = Math.min(1, at / 0.5);
	const eased = lean * lean * (3 - 2 * lean);
	return {
		flip: from.flip + (end - from.flip) * air + rock,
		sweep: -1,
		yaw: from.yaw + (rest.yaw - from.yaw) * eased,
	};
}
