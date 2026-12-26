/**
 * The Play page's live feed (#892): what runs right now, in one read, for
 * the "Live now" cards on titan.tf and the launcher. Each part is null while
 * its event is not running, and the client hides that card.
 *
 *   GET /api/play/live      anyone   the legend, the daily raid, the goal (cached 15 s)
 *   GET /api/play/live/me   user     the viewer's own part in each
 */
import { z } from "zod";

import type { CommunityWeek } from "./challenges";
import { COMMUNITY_BONUS_KINDS } from "./community-bonus";
import type { RaidItem } from "./events";
import { type Legend, legendSchema } from "./legends-hunt";
import { SEASON_CHEST_TIERS } from "./season-rewards";
import { tfClassSchema } from "./tf2-creations/common";

export { PLAY_LIVE_ME_PATH, PLAY_LIVE_PATH } from "./play-live-paths";

/** The next legend in line and when it wakes (the next rotation, #871). */
export interface PlayLiveNext {
	name: string;
	numeral: Legend["numeral"];
	/** ISO time it wakes, always in the future. */
	wakesAt: string;
}

/** Today's daily raid (#775's raids, legacy dailyraid.php). */
export interface PlayLiveRaid extends RaidItem {
	/** ISO time it ends: the next raid starts at 00:01 UTC the day after. */
	endsAt: string;
	/** Gems and XP on its servers, times this (the "2X" chip). */
	multiplier: number;
	/** Its servers that are up now. */
	servers: number;
}

/**
 * The goal's reward as the catalog item it is (#1113), for the item tile:
 * its art (`itemImageUrl`: site-relative or https), name and quality.
 */
export interface PlayLiveRewardItem {
	description: string;
	image: string;
	/** Item definition id, for the preview card's catalog read. */
	itemId: string;
	name: string;
	quality: string;
	type: string;
}

/** The community goal of the week, while it runs. */
export interface PlayLiveGoal extends CommunityWeek {
	/** What everyone who helps gets once the goal is met. */
	reward: string;
	/** That reward as an item; left out when the catalog lacks it. */
	rewardItem?: PlayLiveRewardItem | null;
	/** What the better places get on top; only in a week that pays by place. */
	rewardTop?: string | null;
}

/** A limited campaign: from a week before it opens until it closes (#1684). */
export interface PlayLiveCampaign {
	/** ISO time it closes. */
	endsAt: string;
	/** A site path or https URL; null when it has no picture. */
	image: string | null;
	name: string;
	/** ISO time it opens; in the future while it is only announced. */
	startsAt: string;
}

/** `GET /api/play/live`. */
export interface PlayLive {
	campaign?: PlayLiveCampaign | null;
	goal: PlayLiveGoal | null;
	/** The awake legend at the front of the hunt (shared health, phase). */
	legend: Legend | null;
	/** The legend after it and when it wakes; null when none waits. */
	next: PlayLiveNext | null;
	raid: PlayLiveRaid | null;
}

/** `GET /api/play/live/me`: the signed-in viewer's own part. */
export interface PlayLiveMe {
	/** The part of `goalPoints` earned in Overtime (#1970); only in Overtime. */
	goalOvertimePoints?: number;
	/** Points in this week's community goal (0 without any). */
	goalPoints: number;
	/** Place among the goal's contributors, null at 0 points. */
	goalRank: number | null;
	/** What that place earns; only in a week that pays by place (#1406). */
	goalReward?: string | null;
	/** Damage on the awake legend (0 without any, or with no legend awake). */
	legendDamage: number;
	/** Place on that legend's damage board, null without damage. */
	legendRank: number | null;
}

// Response schemas for the OpenAPI docs (`describe({ response })`). Typed
// against the interfaces above, so a field added there must be added here.
const playLiveUserSchema = z.object({
	avatar: z.string(),
	name: z.string(),
	nameColor: z.string(),
	steamId: z.string(),
	userId: z.string(),
});

const playLiveNextSchema = z.object({
	name: z.string(),
	numeral: legendSchema.shape.numeral,
	wakesAt: z.string(),
});

const playLiveRaidSchema = z.object({
	day: z.string(),
	endsAt: z.string(),
	gamemode: z.string(),
	id: z.string(),
	multiplier: z.number(),
	servers: z.number(),
	startedAt: z.string(),
});

const mapRulesSchema = z.array(
	z.object({
		match: z.enum(["exact", "contains"]),
		pattern: z.string(),
		wave: z.number().optional(),
	})
);

const playLiveGoalSchema = z.object({
	bonus: z
		.object({
			endsAt: z.string().nullable(),
			hours: z.number(),
			kind: z.enum(COMMUNITY_BONUS_KINDS),
			strength: z.number(),
		})
		.nullable()
		.optional(),
	challengeName: z.string(),
	completedAt: z.string().nullable(),
	expiresAt: z.string(),
	goal: z.number(),
	id: z.string(),
	overtime: z
		.object({
			points: z.number(),
			stages: z.array(
				z.object({
					chests: z.array(
						z.object({ count: z.number(), tier: z.enum(SEASON_CHEST_TIERS) })
					),
					points: z.number(),
					share: z.number(),
					stage: z.number(),
				})
			),
			startedAt: z.string(),
		})
		.nullable()
		.optional(),
	participants: z.number(),
	percent: z.number(),
	progress: z.number(),
	reward: z.string(),
	rewardItem: z
		.object({
			description: z.string(),
			image: z.string(),
			itemId: z.string(),
			name: z.string(),
			quality: z.string(),
			type: z.string(),
		})
		.nullable()
		.optional(),
	rewardMultiplier: z.number().optional(),
	rewardsByPlace: z.boolean().optional(),
	rewardTop: z.string().nullable().optional(),
	rules: z
		.object({
			classes: z.array(tfClassSchema),
			maps: mapRulesSchema,
			modes: z.array(z.string()),
			not: z
				.object({ maps: mapRulesSchema, modes: z.array(z.string()) })
				.optional(),
			timeLimit: z
				.object({ fromStart: z.boolean(), seconds: z.number() })
				.nullable(),
		})
		.optional(),
	startedAt: z.string(),
	status: z.enum(["active", "completed"]),
	topContributors: z.array(
		z.object({ points: z.number(), user: playLiveUserSchema.nullable() })
	),
	week: z.number(),
});

const playLiveCampaignSchema = z.object({
	endsAt: z.string(),
	image: z.string().nullable(),
	name: z.string(),
	startsAt: z.string(),
});

/** `GET /api/play/live`. */
export const playLiveSchema: z.ZodType<PlayLive> = z.object({
	campaign: playLiveCampaignSchema.nullable().optional(),
	goal: playLiveGoalSchema.nullable(),
	legend: legendSchema.nullable(),
	next: playLiveNextSchema.nullable(),
	raid: playLiveRaidSchema.nullable(),
});

/** `GET /api/play/live/me`. */
export const playLiveMeSchema: z.ZodType<PlayLiveMe> = z.object({
	goalOvertimePoints: z.number().optional(),
	goalPoints: z.number(),
	goalRank: z.number().nullable(),
	goalReward: z.string().nullable().optional(),
	legendDamage: z.number(),
	legendRank: z.number().nullable(),
});
