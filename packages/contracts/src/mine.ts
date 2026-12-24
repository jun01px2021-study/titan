/**
 * Australium Mine: request and response schemas of `/api/mine`. The helpers,
 * prices and rules are zod free in ./mine-rules (client bundles import them
 * from there). Every amount of ore is in grains, 10 to one ore.
 */
import { z } from "zod";

import { arcadePlayField } from "./arcade-play";
import { arcadeWeekSchema } from "./farm";
import { MINE_GRAINS_MAX, MINE_HELPER_IDS, MINE_RULES } from "./mine-rules";

const count = z.number().int().min(0);
const grains = count.max(MINE_GRAINS_MAX);

export const mineHelperIdSchema = z.enum(MINE_HELPER_IDS);

export const mineDigSchema = z.object({
	/** Hits since the last bundle. The server's clock decides how many count. */
	hits: z.number().int().min(1).max(MINE_RULES.maxBundle),
});
export const mineBuySchema = z.object({
	count: z.number().int().min(1).max(MINE_RULES.levels),
	/** The level the player saw, so the price they saw is the price they pay. */
	from: count.max(MINE_RULES.levels - 1),
	helper: mineHelperIdSchema,
});
export const mineSmeltSchema = z.object({
	bars: z.number().int().min(1).max(MINE_RULES.barsPerDay),
	/** Bars the player saw smelted today. */
	from: count.max(MINE_RULES.barsPerDay),
});
export const mineBlastSchema = z.object({
	/** The vein the player saw. */
	from: count.max(MINE_RULES.veins),
});

export const mineStateSchema = z.object({
	/** What the helpers dug since the player last did something, part of `grains`. */
	away: z.object({
		grains,
		seconds: count,
		/** True when their eight hours are over and they wait. */
		stopped: z.boolean(),
	}),
	/** Bars smelted this UTC day. */
	bars: count.max(MINE_RULES.barsPerDay),
	/** Dug in this vein: how far the rock is open. */
	dug: grains,
	/** Ore in the mine at `now`. */
	grains,
	levels: z.record(mineHelperIdSchema, count.max(MINE_RULES.levels)),
	/** The server's time this was worked out at. */
	now: z.string(),
	/** Seconds the helpers go on digging without a visit. */
	secondsLeft: count,
	vein: count.max(MINE_RULES.veins),
	/** The weekly credit cap the arcade games share. */
	week: arcadeWeekSchema,
});
export type MineState = z.infer<typeof mineStateSchema>;

export const mineDigResultSchema = z.object({
	/** Hits that counted. */
	counted: count,
	state: mineStateSchema,
});
export type MineDigResult = z.infer<typeof mineDigResultSchema>;

export const mineBuyResultSchema = z.object({
	/** Levels bought. */
	count,
	/** Grains they cost. */
	grains,
	state: mineStateSchema,
});
export type MineBuyResult = z.infer<typeof mineBuyResultSchema>;

export const mineSmeltResultSchema = z.object({
	/** Bars smelted; fewer than asked for when the weekly cap allows no more. */
	bars: count,
	creditsCents: count,
	/** Grains they took. */
	grains,
	play: arcadePlayField,
	state: mineStateSchema,
});
export type MineSmeltResult = z.infer<typeof mineSmeltResultSchema>;

export const mineBlastResultSchema = z.object({ state: mineStateSchema });
export type MineBlastResult = z.infer<typeof mineBlastResultSchema>;
