/**
 * Titan Farm: request and response schemas of `/api/farm`. The follows it
 * builds on are in ./follows. The crops, numbers and pure rules are zod free in
 * ./farm-catalog (client bundles import them from there).
 */
import { z } from "zod";

import { arcadePlayField } from "./arcade-play";
import { FARM_BUILDING_IDS } from "./farm-buildings";
import { FARM_CROP_IDS, FARM_RULES } from "./farm-catalog";
import { FARM_MAX_BEDS, FARM_SOILS } from "./farm-land";

export const farmCropIdSchema = z.enum(FARM_CROP_IDS);

/** 1, 10 or "all" (everything the crop still needs, as far as the drips go). */
export const farmWaterAmountSchema = z.union([
	z.literal(1),
	z.literal(10),
	z.literal("all"),
]);

/**
 * The bed an action is for, from 1. Without one the server picks: the first
 * empty bed to plant in, every crop that needs water in bed order, the first
 * ripe crop to harvest.
 */
const bed = z.number().int().min(1).optional();

export const farmPlantSchema = z.object({ bed, cropId: farmCropIdSchema });
export const farmWaterSchema = z.object({
	amount: farmWaterAmountSchema,
	bed,
});
export const farmHarvestRequestSchema = z.object({ bed });
export const farmSeedBuySchema = z.object({
	cropId: farmCropIdSchema,
	quantity: z.number().int().min(1).max(FARM_RULES.seedBuyMax),
});
/** The next plot of land, named by the number its bed gets. */
export const farmLandBuySchema = z.object({
	bed: z
		.number()
		.int()
		.min(FARM_RULES.cropBeds + 1)
		.max(FARM_MAX_BEDS),
});
/** A building the farm does not have yet. */
export const farmBuildingBuySchema = z.object({
	building: z.enum(FARM_BUILDING_IDS),
});
/** The next soil tier for one bed. */
export const farmSoilBuySchema = z.object({
	bed: z.number().int().min(1).max(FARM_MAX_BEDS),
	tier: z
		.number()
		.int()
		.min(1)
		.max(FARM_SOILS.length - 1),
});
export const farmFriendWaterSchema = z.object({
	amount: z.number().int().min(1).max(FARM_RULES.friendWaterMax),
});

const isoDate = z.string();
/** Credits (cents) and XP. */
const idlePaySchema = z.object({
	cents: z.number().int(),
	xp: z.number().int(),
});

export const farmCropStateSchema = z.object({
	/** The bed it grows in, from 1. */
	bed: z.number().int(),
	id: farmCropIdSchema,
	name: z.string(),
	/** Water still needed to reach Harvest. */
	need: z.number().int(),
	plantedAt: isoDate,
	/** 0..1 share of the crop's water. */
	progress: z.number(),
	/** 0 Seedling, 1 Tree, 2 Fruit, 3 Harvest. */
	stage: z.number().int().min(0).max(3),
	stageName: z.string(),
	/** Water poured so far, and the total the crop needs. */
	water: z.number().int(),
	waterNeeded: z.number().int(),
});
export type FarmCropState = z.infer<typeof farmCropStateSchema>;

/**
 * The weekly credit cap the arcade games share (one cap, one counter per UTC
 * week): what may be paid, what was paid, and when the counter resets.
 */
export const arcadeWeekSchema = z.object({
	capCents: z.number().int(),
	paidCents: z.number().int(),
	resetsAt: isoDate,
});
export type ArcadeWeek = z.infer<typeof arcadeWeekSchema>;

export const farmStateSchema = z.object({
	/** Beds the farm has: how many crops grow at the same time. */
	beds: z.number().int(),
	bonusCap: z.number().int(),
	/** The buildings that stand on the farm (./farm-buildings). */
	buildings: z.array(z.enum(FARM_BUILDING_IDS)),
	/** Whether any crop is ripe. */
	canHarvest: z.boolean(),
	checkIn: z.object({ done: z.boolean(), nextAt: isoDate }),
	/** One crop for a view with room for one: the first ripe, else the first. */
	crop: farmCropStateSchema.nullable(),
	/** Every crop growing now, in bed order. */
	crops: z.array(farmCropStateSchema),
	dripCap: z.number().int(),
	/** Seconds from one regen drip to the next. */
	dripSeconds: z.number().int(),
	drips: z.number().int(),
	finds: z.object({ perDay: z.number().int(), today: z.number().int() }),
	friends: z.object({ perDay: z.number().int(), today: z.number().int() }),
	/** Seconds until regen reaches the cap (0 when there). */
	fullInSeconds: z.number().int(),
	harvests: z.number().int(),
	/** Idle pay of the ripe crops (./farm-idle). */
	idle: z.object({
		/** What collecting pays now, within the day's and the week's limit. */
		collect: idlePaySchema,
		/** The most a UTC day pays, and the most that waits. */
		perDay: idlePaySchema,
		/** What the ripe crops earn an hour, boosts included. */
		perHour: z.object({ cents: z.number(), xp: z.number() }),
		/** Collected this UTC day. */
		today: idlePaySchema,
		/** Earned and not collected yet. */
		waiting: idlePaySchema,
	}),
	/** The next plot of land for sale; null once the farm has them all. */
	land: z
		.object({ bed: z.number().int(), priceCents: z.number().int() })
		.nullable(),
	/** Seconds to the next regen drip; null while at or above the cap. */
	nextDripInSeconds: z.number().int().nullable(),
	seeds: z.record(farmCropIdSchema, z.number().int()),
	serverTime: isoDate,
	/** Soil tier of every bed, in bed order (./farm-land). */
	soils: z.array(z.number().int()),
	week: arcadeWeekSchema,
});
export type FarmState = z.infer<typeof farmStateSchema>;

export const farmWaterResultSchema = z.object({
	/** Per-play reward (#989); null when nothing was paid. */
	play: arcadePlayField,
	poured: z.number().int(),
	state: farmStateSchema,
});
export type FarmWaterResult = z.infer<typeof farmWaterResultSchema>;

export const farmPlantResultSchema = z.object({
	play: arcadePlayField,
	state: farmStateSchema,
});
export type FarmPlantResult = z.infer<typeof farmPlantResultSchema>;

export const farmHarvestSchema = z.object({
	cropId: farmCropIdSchema,
	/** Credits held back because the weekly cap was reached. */
	cappedCents: z.number().int(),
	creditsCents: z.number().int(),
	item: z.object({ id: z.string(), name: z.string() }).nullable(),
	seedBack: z.boolean(),
	xp: z.number().int(),
});
export type FarmHarvest = z.infer<typeof farmHarvestSchema>;

export const farmHarvestResultSchema = z.object({
	harvest: farmHarvestSchema,
	play: arcadePlayField,
	state: farmStateSchema,
});
export type FarmHarvestResult = z.infer<typeof farmHarvestResultSchema>;

export const farmSeedBuyResultSchema = z.object({
	balanceCents: z.number().int(),
	costCents: z.number().int(),
	cropId: farmCropIdSchema,
	quantity: z.number().int(),
	state: farmStateSchema,
});
export type FarmSeedBuyResult = z.infer<typeof farmSeedBuyResultSchema>;

/** Land, soil or a building bought: what it cost, what is left and the farm
 * with it. */
export const farmLandBuyResultSchema = z.object({
	balanceCents: z.number().int(),
	costCents: z.number().int(),
	state: farmStateSchema,
});
export type FarmLandBuyResult = z.infer<typeof farmLandBuyResultSchema>;

/** Idle pay collected. */
export const farmIdleResultSchema = z.object({
	creditsCents: z.number().int(),
	state: farmStateSchema,
	xp: z.number().int(),
});
export type FarmIdleResult = z.infer<typeof farmIdleResultSchema>;

export const farmCheckInResultSchema = z.object({
	drips: z.number().int(),
	play: arcadePlayField,
	seed: farmCropIdSchema,
	state: farmStateSchema,
});
export type FarmCheckInResult = z.infer<typeof farmCheckInResultSchema>;

export const farmFriendSchema = z.object({
	avatar: z.string(),
	/** The crop a watering goes to first. */
	crop: z
		.object({
			id: farmCropIdSchema,
			name: z.string(),
			progress: z.number(),
			stage: z.number().int(),
			stageName: z.string(),
		})
		.nullable(),
	/** When the follow both ways is old enough (null when it already is). */
	eligibleAt: isoDate.nullable(),
	/** How many crops grow on their farm. */
	growing: z.number().int(),
	name: z.string(),
	steamId: z.string(),
	wateredToday: z.boolean(),
});
export type FarmFriend = z.infer<typeof farmFriendSchema>;

export const farmFriendsSchema = z.object({
	items: z.array(farmFriendSchema),
	perDay: z.number().int(),
	today: z.number().int(),
});
export type FarmFriends = z.infer<typeof farmFriendsSchema>;

export const farmFriendWaterResultSchema = z.object({
	friend: farmFriendSchema,
	play: arcadePlayField,
	poured: z.number().int(),
	state: farmStateSchema,
	thanks: z.number().int(),
});
export type FarmFriendWaterResult = z.infer<typeof farmFriendWaterResultSchema>;
