// Lost-trail points of `plus.set` (legacy titan/plus/trail/lost.sp). The
// allow-listed particles and special effect indexes (LOST_TRAIL_PARTICLES,
// LOST_TRAIL_SPECIAL) are generated from the game's item schema into
// ./unusual-lists.ts by `bun run game:unusuals`.
import { COSMETIC_RANDOM } from "./cosmetic-options";
import { LOST_TRAIL_PARTICLES, LOST_TRAIL_TAUNT_FROM } from "./unusual-lists";

/** The six particle points ("Apply To All" and the copy menu cover these, not `special`). */
export const LOST_TRAIL_PARTICLE_POINTS = [
	"lFoot",
	"rFoot",
	"lHand",
	"rHand",
	"back",
	"head",
] as const;

/** Lost-trail attachment points (legacy columns lost_LFoot … lost_Special). */
export const LOST_TRAIL_POINTS = [
	...LOST_TRAIL_PARTICLE_POINTS,
	"special",
] as const;
export type LostTrailPoint = (typeof LOST_TRAIL_POINTS)[number];

const FREE_PARTICLES: ReadonlySet<string> = new Set(
	LOST_TRAIL_PARTICLES.slice(0, LOST_TRAIL_TAUNT_FROM)
);

/**
 * True when this value at this point needs Titan+ (#1817): the unusual taunt
 * effects and the whole special point. Free for everyone: the unusual hat
 * effects, `Random` on a particle point (the plugin then picks a hat effect)
 * and "" (off). The same rule as Lost_ValueNeedsPlus of titan-plus.
 */
export function lostTrailNeedsPlus(
	point: LostTrailPoint | "all",
	value: string
): boolean {
	if (value === "") {
		return false;
	}
	if (point === "special") {
		return true;
	}
	return value !== COSMETIC_RANDOM && !FREE_PARTICLES.has(value);
}
