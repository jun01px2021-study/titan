// Guild land: the plots of the farm world and what a member sees and does on
// the plot of their guild. Served by `/api/farm/guild-land`; the numbers are
// in ./farm-guild-land-rules.
import { z } from "zod";

import { farmWaterSchema } from "./farm";
import {
	GUILD_CROP_IDS,
	GUILD_LAND,
	type GuildCropId,
} from "./farm-guild-land-rules";
import { farmVisitSchema } from "./farm-world";
import type { BannerPattern } from "./guilds-rules";
import type { PlayerRef } from "./stats";

/** The guild on a plot: what its banner and its tag are drawn from. */
export interface GuildLandOwner {
	color: string;
	emblem: string;
	guildXp: number;
	id: string;
	name: string;
	pattern: BannerPattern | null;
	tag: string;
}

export interface GuildLandCrop {
	id: GuildCropId;
	name: string;
	/** Drips it takes, all members together. */
	need: number;
	ripe: boolean;
	/** 0 to 3, as on a player's own farm. */
	stage: number;
	water: number;
}

export interface GuildLandPlot {
	crop: GuildLandCrop | null;
	/** Null: the plot is free to buy. */
	guild: GuildLandOwner | null;
	/** Big crops the guild brought in on it. */
	harvests: number;
	number: number;
}

/** `GET /api/farm/guild-land`: every plot, in order. */
export interface GuildLandMap {
	plots: GuildLandPlot[];
}

/** One member's part of the crop that stands now. */
export interface GuildLandShare {
	/** What it pays once the crop is ripe. */
	cents: number;
	drips: number;
	player: PlayerRef;
}

/** `GET /api/farm/guild-land/mine`. */
export interface GuildLandMine {
	/** Drips in the player's own tank. */
	drips: number;
	/** Null for a player in no guild. */
	guild: GuildLandOwner | null;
	/** True for the ranks that buy the land and choose the crop. */
	manages: boolean;
	nextDripInSeconds: number | null;
	/** Null while the guild owns no land. */
	plot:
		| (GuildLandPlot & {
				/** True while one more week can be paid ahead. */
				canPayUpkeep: boolean;
				/** The land goes back on sale then. */
				paidUntil: string;
				/** Who watered the crop that stands now, most drips first. */
				shares: GuildLandShare[];
		  })
		| null;
	/** The player's shares of ripe crops, also of a guild they left. */
	waiting: {
		cents: number;
		/** What the week's limit lets them collect of it now. */
		payCents: number;
		xp: number;
	};
}

export interface GuildLandPaid {
	balanceCents: number;
	costCents: number;
	state: GuildLandMine;
}
export interface GuildLandPlanted {
	state: GuildLandMine;
}
export interface GuildLandWatered {
	poured: number;
	/** True when these drips made the crop ripe. */
	ripe: boolean;
	state: GuildLandMine;
}
export interface GuildLandCollected {
	creditsCents: number;
	state: GuildLandMine;
	xp: number;
}

/* -------------------------------- requests -------------------------------- */

export const guildLandBuySchema = z.object({
	number: z.number().int().min(1).max(GUILD_LAND.plots),
});
/** Names the end of the paid time the player saw, so a week is paid once. */
export const guildLandUpkeepSchema = z.object({
	paidUntil: z.iso.datetime(),
});
export const guildLandPlantSchema = z.object({
	cropId: z.enum(GUILD_CROP_IDS),
});
export const guildLandWaterSchema = farmWaterSchema.pick({ amount: true });

/* -------------------------------- responses ------------------------------- */

export const guildLandOwnerSchema = z.object({
	color: z.string(),
	emblem: z.string(),
	guildXp: z.number(),
	id: z.string(),
	name: z.string(),
	pattern: z.string().nullable(),
	tag: z.string(),
});
const plotSchema = z.object({
	crop: z
		.object({
			id: z.enum(GUILD_CROP_IDS),
			name: z.string(),
			need: z.number().int(),
			ripe: z.boolean(),
			stage: z.number().int(),
			water: z.number().int(),
		})
		.nullable(),
	guild: guildLandOwnerSchema.nullable(),
	harvests: z.number().int(),
	number: z.number().int(),
});

/** Response doc of `GET /api/farm/guild-land` (the OpenAPI export). */
export const guildLandMapSchema = z.object({ plots: z.array(plotSchema) });

/** Response doc of `GET /api/farm/guild-land/mine`. */
export const guildLandMineSchema = z.object({
	drips: z.number().int(),
	guild: guildLandOwnerSchema.nullable(),
	manages: z.boolean(),
	nextDripInSeconds: z.number().int().nullable(),
	plot: plotSchema
		.extend({
			canPayUpkeep: z.boolean(),
			paidUntil: z.string(),
			shares: z.array(
				z.object({
					cents: z.number().int(),
					drips: z.number().int(),
					player: farmVisitSchema.shape.player,
				})
			),
		})
		.nullable(),
	waiting: z.object({
		cents: z.number().int(),
		payCents: z.number().int(),
		xp: z.number().int(),
	}),
});

export const guildLandPaidSchema = z.object({
	balanceCents: z.number().int(),
	costCents: z.number().int(),
	state: guildLandMineSchema,
});
export const guildLandPlantedSchema = z.object({ state: guildLandMineSchema });
export const guildLandWateredSchema = z.object({
	poured: z.number().int(),
	ripe: z.boolean(),
	state: guildLandMineSchema,
});
export const guildLandCollectedSchema = z.object({
	creditsCents: z.number().int(),
	state: guildLandMineSchema,
	xp: z.number().int(),
});
