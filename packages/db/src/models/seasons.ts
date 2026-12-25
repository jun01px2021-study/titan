// Seasons (new): 1-month seasons aligned to UTC calendar months.
// Season XP mirrors every profile XP grant; the freeze job snapshots the
// final standings and grants the season badges.
//
// New models (no legacy table), next to the progression work package.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export const SEASON_STATUSES = ["active", "frozen"] as const;
export type SeasonStatus = (typeof SEASON_STATUSES)[number];

const seasonSchema = new Schema(
	{
		endsAt: { required: true, type: Date }, // exclusive (the 1st of the next month)
		/** Set by the freeze job once standings and badges are written. */
		frozenAt: { type: Date },
		name: { required: true, type: String }, // "Season N"
		number: { min: 1, required: true, type: Number },
		/** Players in the frozen standings. */
		players: { default: 0, min: 0, type: Number },
		/** Set once every top 100 place of the frozen season is paid (or skipped). */
		rewardsPaidAt: { type: Date },
		startsAt: { required: true, type: Date },
		status: {
			default: "active",
			enum: SEASON_STATUSES,
			required: true,
			type: String,
		},
	},
	{ collection: "seasons", timestamps: true }
);
seasonSchema.index({ number: 1 }, { unique: true });
seasonSchema.index({ status: 1, number: 1 });

export const SeasonModel = defineModel("Season", seasonSchema);
export type Season = InferSchemaType<typeof seasonSchema>;

/**
 * Per-season stats (#472, the set brought over from Renown): counted by the
 * game servers (`stat:<key>` and `amount:<key>` hot counters, the playtime
 * counters for `timePlayed` in seconds) for the season the event falls in.
 * Every key is a pickable season leaderboard.
 */
export const SEASON_STAT_KEYS = [
	"kills",
	"robotKills",
	"giantsKilled",
	"assists",
	"deaths",
	"damage",
	"headshots",
	"backstabs",
	"critKills",
	"sentryKills",
	"buildingsBuilt",
	"buildingsDestroyed",
	"healing",
	"uberchargesDeployed",
	"revives",
	"captures",
	"creditsCollected",
	"damageTaken",
	"roundsWon",
	"timePlayed",
] as const;
export type SeasonStatKey = (typeof SEASON_STAT_KEYS)[number];

const seasonStatsSchema = new Schema(
	{
		assists: { default: 0, min: 0, type: Number },
		backstabs: { default: 0, min: 0, type: Number },
		buildingsBuilt: { default: 0, min: 0, type: Number },
		buildingsDestroyed: { default: 0, min: 0, type: Number },
		captures: { default: 0, min: 0, type: Number },
		creditsCollected: { default: 0, min: 0, type: Number },
		critKills: { default: 0, min: 0, type: Number },
		damage: { default: 0, min: 0, type: Number },
		damageTaken: { default: 0, min: 0, type: Number },
		deaths: { default: 0, min: 0, type: Number },
		giantsKilled: { default: 0, min: 0, type: Number },
		headshots: { default: 0, min: 0, type: Number },
		healing: { default: 0, min: 0, type: Number },
		kills: { default: 0, min: 0, type: Number },
		revives: { default: 0, min: 0, type: Number },
		robotKills: { default: 0, min: 0, type: Number },
		roundsWon: { default: 0, min: 0, type: Number },
		sentryKills: { default: 0, min: 0, type: Number },
		timePlayed: { default: 0, min: 0, type: Number },
		uberchargesDeployed: { default: 0, min: 0, type: Number },
	},
	{ _id: false }
);

/** One row per (season, player): the season XP, bumped with every XP grant, and the season stats. */
const seasonPlayerSchema = new Schema(
	{
		/** ISO2 code (stats `countryCode`), unset when unknown. Refreshed on every grant. */
		country: { type: String },
		season: { min: 1, required: true, type: Number },
		stats: { default: () => ({}), type: seasonStatsSchema },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
		xp: { default: 0, min: 0, type: Number },
	},
	{ collection: "season_players", timestamps: true }
);
seasonPlayerSchema.index({ season: 1, userId: 1 }, { unique: true });
seasonPlayerSchema.index({ season: 1, xp: -1, _id: 1 });
/** One index per stat board: top 100 of a season by that stat, sorted from the index. */
for (const key of SEASON_STAT_KEYS) {
	seasonPlayerSchema.index(
		{ season: 1, [`stats.${key}`]: -1, _id: 1 },
		{ partialFilterExpression: { [`stats.${key}`]: { $gt: 0 } } }
	);
}
seasonPlayerSchema.index(
	{ country: 1, season: 1, xp: -1, _id: 1 },
	{ partialFilterExpression: { country: { $exists: true } } }
);
seasonPlayerSchema.index({ steamId: 1, season: -1 });

export const SeasonPlayerModel = defineModel(
	"SeasonPlayer",
	seasonPlayerSchema
);
export type SeasonPlayer = InferSchemaType<typeof seasonPlayerSchema>;

/** Final standings of a frozen season (every player, written by the freeze job). */
const seasonStandingSchema = new Schema(
	{
		country: { type: String },
		/** Rank inside `country` (competition ranking), unset without a country. */
		countryRank: { min: 1, type: Number },
		level: { min: 1, required: true, type: Number },
		/** Competition ranking: ties share the rank (1, 2, 2, 4). */
		rank: { min: 1, required: true, type: Number },
		season: { min: 1, required: true, type: Number },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
		xp: { min: 0, required: true, type: Number },
	},
	{ collection: "season_standings", timestamps: true }
);
seasonStandingSchema.index({ season: 1, userId: 1 }, { unique: true });
seasonStandingSchema.index({ season: 1, rank: 1, _id: 1 });
seasonStandingSchema.index(
	{ country: 1, season: 1, countryRank: 1, _id: 1 },
	{ partialFilterExpression: { country: { $exists: true } } }
);
seasonStandingSchema.index({ steamId: 1, season: -1 });

export const SeasonStandingModel = defineModel(
	"SeasonStanding",
	seasonStandingSchema
);
export type SeasonStanding = InferSchemaType<typeof seasonStandingSchema>;

export const SEASON_BADGE_KINDS = [
	"top1",
	"top10",
	"top100",
	"level5",
	"level15",
	"level30",
	"level50",
] as const;
export type SeasonBadgeKind = (typeof SEASON_BADGE_KINDS)[number];

/** Profile badges granted at season end (never currency). Unique per (user, season, kind). */
const seasonBadgeSchema = new Schema(
	{
		kind: { enum: SEASON_BADGE_KINDS, required: true, type: String },
		label: { required: true, type: String }, // "Season 3 top 10"
		season: { min: 1, required: true, type: Number },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "season_badges", timestamps: true }
);
seasonBadgeSchema.index({ userId: 1, season: 1, kind: 1 }, { unique: true });
seasonBadgeSchema.index({ steamId: 1, season: -1 });

export const SeasonBadgeModel = defineModel("SeasonBadge", seasonBadgeSchema);
export type SeasonBadge = InferSchemaType<typeof seasonBadgeSchema>;

/**
 * The community goal of a season (#532), made once per season: what every
 * player together has to reach on each track, and which milestones they
 * reached. The event of the milestone boost has this row's id.
 */
const seasonGoalSchema = new Schema(
	{
		/** Set once the final stats of the frozen season are counted and paid. */
		closedAt: { type: Date },
		goals: {
			healing: { min: 1, required: true, type: Number },
			kills: { min: 1, required: true, type: Number },
			rounds: { min: 1, required: true, type: Number },
		},
		/** Milestones reached, once each; they stay reached. */
		reached: {
			default: [],
			type: [
				new Schema(
					{
						at: { required: true, type: Date },
						percent: { required: true, type: Number },
					},
					{ _id: false }
				),
			],
		},
		season: { min: 1, required: true, type: Number },
	},
	{ collection: "season_goals", timestamps: true }
);
seasonGoalSchema.index({ season: 1 }, { unique: true });

export const SeasonGoalModel = defineModel("SeasonGoal", seasonGoalSchema);
export type SeasonGoal = InferSchemaType<typeof seasonGoalSchema>;

/**
 * One chest paid for one milestone of a season's goal (#532). The unique index
 * is the pay-once guard: the row is written with the chest, in one transaction.
 */
const seasonGoalRewardSchema = new Schema(
	{
		percent: { required: true, type: Number },
		season: { min: 1, required: true, type: Number },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "season_goal_rewards", timestamps: true }
);
seasonGoalRewardSchema.index(
	{ season: 1, userId: 1, percent: 1 },
	{ unique: true }
);

export const SeasonGoalRewardModel = defineModel(
	"SeasonGoalReward",
	seasonGoalRewardSchema
);
export type SeasonGoalReward = InferSchemaType<typeof seasonGoalRewardSchema>;

export const SEASON_REWARD_STATUSES = ["paid", "skipped"] as const;
export const SEASON_REWARD_SKIPS = ["banned", "deleted", "excluded"] as const;

/**
 * The season rank reward of one top 100 place (#753): written once per
 * (season, player) when the frozen season is paid. The unique index is the
 * pay-once guard: the row is created in the same transaction as the wallet
 * credits and the chests, so a second run, a retried job or a restart finds
 * the row and pays nothing. A `skipped` row (banned or deleted account) keeps
 * the place from being paid later. A `paid` row is the player's rank badge.
 */
const seasonRewardSchema = new Schema(
	{
		chests: {
			count: { default: 0, min: 0, type: Number },
			tier: { type: String },
		},
		creditsCents: { default: 0, min: 0, type: Number },
		gems: { default: 0, min: 0, type: Number },
		rank: { min: 1, required: true, type: Number },
		season: { min: 1, required: true, type: Number },
		skip: { enum: SEASON_REWARD_SKIPS, type: String },
		status: { enum: SEASON_REWARD_STATUSES, required: true, type: String },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
		/** Career XP paid (never season XP). */
		xp: { default: 0, min: 0, type: Number },
	},
	{ collection: "season_rewards", timestamps: true }
);
seasonRewardSchema.index({ season: 1, userId: 1 }, { unique: true });
seasonRewardSchema.index({ season: 1, rank: 1, _id: 1 });
seasonRewardSchema.index({ steamId: 1, season: -1 });

export const SeasonRewardModel = defineModel(
	"SeasonReward",
	seasonRewardSchema
);
export type SeasonReward = InferSchemaType<typeof seasonRewardSchema>;
