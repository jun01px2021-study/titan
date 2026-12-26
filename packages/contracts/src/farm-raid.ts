// Robot raids on guild land: today's raid on every row of plots, the player's
// part in it and the weekly guild leaderboard. Served by `/api/farm/raids`;
// the numbers are in ./farm-raid-rules, the fight is Farm defence's
// (./farm-defence, mode "raid").
import { z } from "zod";

import { farmCropIdSchema } from "./farm";
import { type GuildLandOwner, guildLandOwnerSchema } from "./farm-guild-land";

export interface RaidRow {
	/** Waves the defenders have to hold together. */
	goal: number;
	/** The guilds the robots are after, in the order of their plots. */
	guilds: GuildLandOwner[];
	held: boolean;
	/** The row, counted from 1. */
	row: number;
	/** Waves held so far: everyone's best run of the day. */
	waves: number;
}

export interface RaidGuildRow {
	/** Players who held waves for it this week. */
	defenders: number;
	guild: GuildLandOwner;
	rank: number;
	waves: number;
}

/** `GET /api/farm/raids`. */
export interface FarmRaids {
	/** The day's number, as the daily challenge counts them. */
	day: number;
	endsAt: string;
	/** Null when signed out or without guild land. */
	me: {
		/** False while no raid is on for the row, or the player defended another
		 * one today. */
		canDefend: boolean;
		row: number;
		/** The player's best run in today's raid. */
		waves: number;
	} | null;
	/** Rewards of raids the player helped to hold. */
	reward: {
		cents: number;
		/** What the week's limit lets them collect of it now. */
		payCents: number;
		seeds: number;
	};
	/** Rows with a raid today, in order. */
	rows: RaidRow[];
	week: {
		/** The guild on top last week, null when nobody defended. */
		last: RaidGuildRow | null;
		/** The player's own guild, null when it held no wave this week. */
		mine: RaidGuildRow | null;
		rows: RaidGuildRow[];
	};
}

export interface RaidCollected {
	creditsCents: number;
	seeds: z.infer<typeof farmCropIdSchema>[];
	state: FarmRaids;
}

/* -------------------------------- responses ------------------------------- */

const guildRowSchema = z.object({
	defenders: z.number().int(),
	guild: guildLandOwnerSchema,
	rank: z.number().int(),
	waves: z.number().int(),
});

/** Response doc of `GET /api/farm/raids` (the OpenAPI export). */
export const farmRaidsSchema = z.object({
	day: z.number().int(),
	endsAt: z.string(),
	me: z
		.object({
			canDefend: z.boolean(),
			row: z.number().int(),
			waves: z.number().int(),
		})
		.nullable(),
	reward: z.object({
		cents: z.number().int(),
		payCents: z.number().int(),
		seeds: z.number().int(),
	}),
	rows: z.array(
		z.object({
			goal: z.number().int(),
			guilds: z.array(guildLandOwnerSchema),
			held: z.boolean(),
			row: z.number().int(),
			waves: z.number().int(),
		})
	),
	week: z.object({
		last: guildRowSchema.nullable(),
		mine: guildRowSchema.nullable(),
		rows: z.array(guildRowSchema),
	}),
});

export const raidCollectedSchema = z.object({
	creditsCents: z.number().int(),
	seeds: z.array(farmCropIdSchema),
	state: farmRaidsSchema,
});
