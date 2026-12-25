// Titan Farm (`@hype/contracts/farm-catalog`, apps/server/src/services/farm).
//
// One plot per player holds the drip meter, the crops in its beds and the
// seed bag. Every write to a plot is conditional on its version `v`, inside a
// transaction, so concurrent waters, plants and harvests can not both apply.
// A harvest takes the crop out of its bed (one conditional update) and inserts a
// FarmHarvest row unique on the crop's `runId`: a crop pays once.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const cropFields = {
	cropId: { required: true, type: String },
	plantedAt: { required: true, type: Date },
	/** One id per planting: the exactly-once key of its harvest. */
	runId: { required: true, type: Schema.Types.ObjectId },
	water: { default: 0, type: Number },
} as const;

/** The one crop of a farm saved before there were beds. */
const cropSchema = new Schema(cropFields, { _id: false });

const bedCropSchema = new Schema(
	{
		...cropFields,
		/** The bed it grows in, from 1. */
		bed: { required: true, type: Number },
		/** When it had all its water: idle pay counts from here. */
		ripeAt: { type: Date },
	},
	{ _id: false }
);

const farmPlotSchema = new Schema(
	{
		/** Ids of the buildings bought (@hype/contracts/farm-buildings). */
		buildings: { default: () => [], type: [String] },
		/** UTC day of the last daily check-in. */
		checkInDay: { default: "", type: String },
		/**
		 * Farms from before there were beds: their one crop. Read as the crop of
		 * the first free bed and moved into `crops` by the next write to a bed
		 * (services/farm/crops.ts).
		 */
		crop: { default: null, type: cropSchema },
		/** The crops growing now, at most one a bed. */
		crops: { default: () => [], type: [bedCropSchema] },
		/** Drips stored at `dripsAt` (regen is derived from the time). */
		drips: { default: 0, type: Number },
		dripsAt: { required: true, type: Date },
		/** Found seeds from play time on `findDay`. */
		findCount: { default: 0, type: Number },
		findDay: { default: "", type: String },
		/** Friends watered on `friendDay`. */
		friendCount: { default: 0, type: Number },
		friendDay: { default: "", type: String },
		harvests: { default: 0, type: Number },
		/** Idle pay kept at `idleAt`, with fractions; later pay is derived from
		 * the ripe crops and the time (services/farm/idle.ts). */
		idleAt: { type: Date },
		idleCents: { default: 0, type: Number },
		/** Idle pay collected on `idleDay` (UTC). */
		idleDay: { default: "", type: String },
		idleDayCents: { default: 0, type: Number },
		idleDayXp: { default: 0, type: Number },
		idleXp: { default: 0, type: Number },
		/** Plots of land bought; each is one more bed (contracts/farm-land). */
		land: { default: 0, type: Number },
		/** Active play seconds not yet rolled for a found seed. */
		playSeconds: { default: 0, type: Number },
		/** Seeds owned, by crop id. */
		seeds: { default: () => ({}), type: Map, of: Number },
		/** Soil tier by bed number; a bed that is not in it has plain dirt. */
		soil: { default: () => ({}), type: Map, of: Number },
		steamId: { required: true, type: String },
		userId: { required: true, type: Schema.Types.ObjectId },
		/** Version: every plot write matches and bumps it. */
		v: { default: 0, type: Number },
	},
	{ collection: "farm_plots", timestamps: true, versionKey: false }
);
farmPlotSchema.index({ userId: 1 }, { unique: true });
farmPlotSchema.index({ steamId: 1 }, { unique: true });
/** The farm leaderboard: most crops collected first. */
farmPlotSchema.index({ harvests: -1, _id: 1 });
/**
 * The farm world: farms with a harvest, in the order they were started. Most
 * plots belong to players who only opened the page once and are not in it.
 */
farmPlotSchema.index(
	{ _id: 1, harvests: 1 },
	{ partialFilterExpression: { harvests: { $gt: 0 } } }
);

export const FarmPlotModel = defineModel("FarmPlot", farmPlotSchema);
export type FarmPlot = InferSchemaType<typeof farmPlotSchema>;

/** One collected crop (history + the second exactly-once guard). */
const farmHarvestSchema = new Schema(
	{
		cappedCents: { default: 0, type: Number },
		createdAt: { default: Date.now, immutable: true, type: Date },
		creditsCents: { default: 0, type: Number },
		cropId: { required: true, type: String },
		itemId: { default: null, type: Schema.Types.ObjectId },
		runId: { required: true, type: Schema.Types.ObjectId },
		seedBack: { default: false, type: Boolean },
		/** `web` or `game`. */
		source: { required: true, type: String },
		userId: { required: true, type: Schema.Types.ObjectId },
		week: { required: true, type: String },
		xp: { default: 0, type: Number },
	},
	{ collection: "farm_harvests", versionKey: false }
);
farmHarvestSchema.index({ runId: 1 }, { unique: true });
farmHarvestSchema.index({ userId: 1, createdAt: -1, _id: -1 });

export const FarmHarvestModel = defineModel("FarmHarvest", farmHarvestSchema);
export type FarmHarvestRow = InferSchemaType<typeof farmHarvestSchema>;

/** Farm credits paid per player and UTC week (the weekly cap). */
const farmWeekSchema = new Schema(
	{
		paidCents: { default: 0, type: Number },
		userId: { required: true, type: Schema.Types.ObjectId },
		/** Monday of the UTC week, `YYYY-MM-DD`. */
		week: { required: true, type: String },
	},
	{ collection: "farm_weeks", versionKey: false }
);
farmWeekSchema.index({ userId: 1, week: 1 }, { unique: true });

export const FarmWeekModel = defineModel("FarmWeek", farmWeekSchema);

/** One friend watering: once per giver, friend and UTC day. */
const farmFriendWaterSchema = new Schema(
	{
		amount: { required: true, type: Number },
		createdAt: { default: Date.now, immutable: true, type: Date },
		day: { required: true, type: String },
		giverId: { required: true, type: Schema.Types.ObjectId },
		targetId: { required: true, type: Schema.Types.ObjectId },
		thanks: { default: 0, type: Number },
	},
	{ collection: "farm_friend_waters", versionKey: false }
);
farmFriendWaterSchema.index(
	{ giverId: 1, targetId: 1, day: 1 },
	{ unique: true }
);
farmFriendWaterSchema.index({ giverId: 1, day: 1 });

export const FarmFriendWaterModel = defineModel(
	"FarmFriendWater",
	farmFriendWaterSchema
);

/**
 * Farm perks of the Idle server (`!farmshop`, #1754): the time left per perk
 * and what the player switched on. Every write locks the row first, inside
 * the event's transaction.
 */
const farmPerkTimeSchema = new Schema(
	{
		earnDay: { default: "", type: String },
		/** Seconds of farm time earned as a target on `earnDay`. */
		earnedSeconds: { default: 0, type: Number },
		/** Bit mask of the perks switched on (`FARM_PERKS` order). */
		mask: { default: 0, type: Number },
		rate: { default: 5, type: Number },
		/** Seconds left, by perk id; `all` is time of every perk together. */
		seconds: { default: () => ({}), type: Map, of: Number },
		/** When `mask` and `rate` were last chosen. */
		setAt: { default: null, type: Date },
		steamId: { required: true, type: String },
		/** Kills of our own target, all time (#1950). They pay nothing. */
		targetKills: { default: 0, type: Number },
		/** Seconds as a target not yet paid. */
		targetSeconds: { default: 0, type: Number },
		userId: { required: true, type: Schema.Types.ObjectId },
		/** Bumped by every write: the row's lock. */
		v: { default: 0, type: Number },
	},
	{ collection: "farm_perk_times", timestamps: true, versionKey: false }
);
farmPerkTimeSchema.index({ userId: 1 }, { unique: true });
farmPerkTimeSchema.index({ steamId: 1 }, { unique: true });
// The top 10 of kills of our own target.
farmPerkTimeSchema.index({ targetKills: -1, _id: 1 });

export const FarmPerkTimeModel = defineModel(
	"FarmPerkTime",
	farmPerkTimeSchema
);
export type FarmPerkTime = InferSchemaType<typeof farmPerkTimeSchema>;
