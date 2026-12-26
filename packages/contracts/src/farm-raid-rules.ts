/**
 * Robot raids on guild land. Plots stand in rows of neighbours, and once a
 * UTC day robots attack every row with guild land on it. Members of the
 * guilds on the row hold waves of the same Farm defence fight, and the waves
 * of all of them count together. A row that reaches its goal pays everyone
 * who defended it; one that does not loses part of its crops. Zod free.
 */
import { hash32 } from "./climb-rng";
import { GUILD_LAND } from "./farm-guild-land-rules";

export const RAID = {
	/** Guilds on the weekly leaderboard. */
	boardSize: 10,
	/** Percent of its growth an unripe crop loses with its row. */
	damagePercent: 20,
	/** Waves a row has to hold for every guild on it. */
	goalPerGuild: 15,
	/** Runs of the day still count this long after it: the longest fight lasts
	 * 40 minutes. */
	graceMs: 45 * 60_000,
	/** Waves a player has to hold in one run for a part of the reward. */
	minWaves: 5,
	/** Plots in a row. */
	plotsPerRow: 6,
	/** Credits (cents) for everyone who defended a row that held. */
	rewardCents: 500,
	/** Random seeds for them. */
	rewardSeeds: 1,
} as const;

export const RAID_ROWS = Math.ceil(GUILD_LAND.plots / RAID.plotsPerRow);

/** The row a plot stands in, counted from 1. */
export const raidRowOf = (plot: number): number =>
	Math.ceil(plot / RAID.plotsPerRow);

/** The waves of a row's raid: its own every day, the same for every defender. */
export const raidSeed = (day: number, row: number): number =>
	hash32(`titan-farm-raid:${day}:${row}`);

export const raidGoal = (guilds: number): number => guilds * RAID.goalPerGuild;

/** Drips of growth an unripe crop loses in a raid that got through. */
export const raidDamage = (water: number): number =>
	Math.floor((water * RAID.damagePercent) / 100);
