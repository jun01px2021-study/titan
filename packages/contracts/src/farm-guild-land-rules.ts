/**
 * Guild land in the farm world: numbered plots a guild buys, one each, and
 * keeps with a weekly upkeep. One big crop grows on a plot at a time. Every
 * member waters it with their own drips and is paid for the drips they
 * poured. Shared by the server (which decides) and the web. Zod free.
 */
import {
	FARM_CROP_IDS,
	type FarmCrop,
	type FarmCropId,
	farmCrop,
} from "./farm-catalog";
import { DAY_MS } from "./utc-day";

export const GUILD_LAND = {
	/** Weeks of upkeep a plot can be paid ahead. */
	maxWeeksAhead: 4,
	/** Plots in the farm world. */
	plots: 24,
	/** Price (cents) of a free plot, with its first week. */
	priceCents: 25_000,
	/** Days before the land is gone that the guild's officers are told. */
	reminderDays: 2,
	/** Price (cents) of one more week. */
	upkeepCents: 5000,
	/** Days one upkeep payment lasts. */
	upkeepDays: 7,
	/** XP a member gets for each drip they poured. */
	xpPerDrip: 1,
} as const;

/** What one upkeep payment adds to the time a plot is kept. */
export const GUILD_UPKEEP_MS = GUILD_LAND.upkeepDays * DAY_MS;

export interface GuildCrop {
	/** Credits (cents) for every 100 drips a member poured into it. */
	centsPer100Drips: number;
	id: FarmCropId;
	/** Drips from planting to ripe, all members together. */
	water: number;
}

export const GUILD_CROP_IDS = [
	"corn",
	"wheat",
	"pumpkin",
] as const satisfies readonly FarmCropId[];
export type GuildCropId = (typeof GUILD_CROP_IDS)[number];

/**
 * In order of size. They need no seed, so they pay about what a crop on a
 * player's own farm pays after the price of its seed; a bigger one pays a
 * little more a drip because it takes the guild longer.
 */
const CROPS: Record<GuildCropId, Omit<GuildCrop, "id">> = {
	corn: { centsPer100Drips: 300, water: 1500 },
	pumpkin: { centsPer100Drips: 350, water: 10_000 },
	wheat: { centsPer100Drips: 325, water: 4000 },
};

export const isGuildCropId = (value: string): value is GuildCropId =>
	(GUILD_CROP_IDS as readonly string[]).includes(value);

export const guildCrop = (id: GuildCropId): GuildCrop & { name: string } => ({
	...CROPS[id],
	id,
	name: farmCrop(id).name,
});

export const GUILD_CROPS = GUILD_CROP_IDS.map(guildCrop);

/** What `drips` poured into a crop earn once it is ripe (whole cents). */
export const guildCropPay = (
	id: GuildCropId,
	drips: number
): { cents: number; xp: number } => ({
	cents: Math.floor((drips * CROPS[id].centsPer100Drips) / 100),
	xp: drips * GUILD_LAND.xpPerDrip,
});

/** Credits (cents) a drip in a player's own crop brings after its seed. */
export const ownCentsPerDrip = (crop: FarmCrop): number =>
	(crop.creditsCents - crop.priceCents) / crop.water;

/** The best of them, which guild crops are measured against. */
export const bestOwnCentsPerDrip = (): number =>
	Math.max(...FARM_CROP_IDS.map((id) => ownCentsPerDrip(farmCrop(id))));

export const isGuildPlotNumber = (value: number): boolean =>
	Number.isInteger(value) && value >= 1 && value <= GUILD_LAND.plots;

/** Whether one more week fits in the time a plot can be paid ahead. */
export const canPayGuildUpkeep = (paidUntil: number, now: number): boolean =>
	paidUntil > now &&
	paidUntil + GUILD_UPKEEP_MS - now <=
		GUILD_LAND.maxWeeksAhead * GUILD_UPKEEP_MS;
