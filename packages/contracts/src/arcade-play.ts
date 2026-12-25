/**
 * What an arcade play paid (titantf/titan#989), as every rewarded arcade
 * answer carries it. The amounts and daily caps are in ./arcade-play-rules
 * (client bundles import them there, without zod).
 */
import { z } from "zod";

import { ARCADE_PLAY_GAMES } from "./arcade-play-rules";

export {
	ARCADE_PLAY_BATTLEPASS,
	ARCADE_PLAY_GAMES,
	ARCADE_PLAY_RULES,
	type ArcadePlayAction,
	type ArcadePlayGame,
} from "./arcade-play-rules";

/** What one play paid, shown in the game right after it. */
export const arcadePlayRewardSchema = z.object({
	action: z.string(),
	/** Battle-pass XP added (0 at the daily cap or without a campaign). */
	battlepassXp: z.number().int().min(0),
	/** True when the daily cap cut this play's XP. */
	capped: z.boolean(),
	/** Gems of the "Play the Arcade" daily task, paid by the first play of its 24 hours. */
	dailyGems: z.number().int().min(0),
	game: z.enum(ARCADE_PLAY_GAMES),
	/** Career levels reached by this play. */
	levelUps: z.array(z.number().int()),
	/** Career XP added (after boosts and the rebirth boost). */
	xp: z.number().int().min(0),
	/** This game's daily XP cap. */
	xpCap: z.number().int().min(0),
	/** Base XP this game paid today, this play included. */
	xpToday: z.number().int().min(0),
});
export type ArcadePlayReward = z.infer<typeof arcadePlayRewardSchema>;

/** The optional field every rewarded arcade answer carries. */
export const arcadePlayField = arcadePlayRewardSchema.nullable().optional();
