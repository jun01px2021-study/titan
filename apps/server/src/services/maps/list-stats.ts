// The last 30 and the last 7 days of the map list, from what every server
// records for every map: the 5-minute player samples (server_stats:
// player-seconds and the peak, bots excluded) and the joins (server_connects:
// unique players). Keyed by lower-case BSP name (`mapKey`).
import type { MapSummary } from "@hype/contracts/maps";
import { ServerConnectModel, ServerStatModel } from "@hype/db";

import { SERVER_STAT_SLOT_MS } from "../stats/server-stat";
import { dayAt, lastDays, mapKey, RECENT_DAYS } from "./keys";

export type Last30 = MapSummary["last30"];

/** A map nobody played in the window. */
export const NO_PLAY: Last30 = {
	peakPlayers: 0,
	secondsPlayed: 0,
	uniquePlayers: 0,
};

/** What was played lately, per map. */
export interface RecentPlay {
	last30: Map<string, Last30>;
	/** Player-seconds in the last `WEEK_DAYS` days. */
	week: Map<string, number>;
}

/** Days of the "this week" window (today included). */
const WEEK_DAYS = 7;
const SLOT_SECONDS = SERVER_STAT_SLOT_MS / 1000;

/** UTC midnight starting the last `days` days, today included. */
const since = (days: number, now: Date | number): Date =>
	dayAt(lastDays(days, now)[0] ?? "");

/** UTC midnight starting the window (`RECENT_DAYS` days, today included). */
export const last30Since = (now: Date | number): Date =>
	since(RECENT_DAYS, now);

/** The names as stored and lower-cased: servers report the BSP file name. */
export const mapSpellings = (names: readonly string[]): string[] => [
	...new Set(names.flatMap((name) => [name, mapKey(name)])),
];

/**
 * Player-seconds, peak and unique players of each named map in the last 30
 * days, and its player-seconds this week, in one read of the samples. Maps
 * without samples or joins are absent from the result.
 */
export async function recentPlay(
	names: readonly string[],
	now: Date
): Promise<RecentPlay> {
	const last30 = new Map<string, Last30>();
	const week = new Map<string, number>();
	if (names.length === 0) {
		return { last30, week };
	}
	const from = last30Since(now);
	const map = { $in: mapSpellings(names) };
	const [samples, joins] = await Promise.all([
		ServerStatModel.aggregate<{
			_id: string;
			peak: number;
			seconds: number;
			week: number;
		}>([
			{ $match: { date: { $gte: from }, map } },
			{
				$project: {
					date: 1,
					humans: { $max: [0, { $subtract: ["$players", "$bots"] }] },
					key: { $toLower: "$map" },
				},
			},
			{
				$group: {
					_id: "$key",
					peak: { $max: "$humans" },
					seconds: { $sum: { $multiply: ["$humans", SLOT_SECONDS] } },
					week: {
						$sum: {
							$cond: [
								{ $gte: ["$date", since(WEEK_DAYS, now)] },
								{ $multiply: ["$humans", SLOT_SECONDS] },
								0,
							],
						},
					},
				},
			},
		]),
		ServerConnectModel.aggregate<{ _id: string; players: number }>([
			{ $match: { createdAt: { $gte: from }, map } },
			{ $group: { _id: { key: { $toLower: "$map" }, steamId: "$steamId" } } },
			{ $group: { _id: "$_id.key", players: { $sum: 1 } } },
		]),
	]);
	const entry = (key: string): Last30 => {
		const known = last30.get(key) ?? { ...NO_PLAY };
		last30.set(key, known);
		return known;
	};
	for (const row of samples) {
		const totals = entry(row._id);
		totals.peakPlayers = row.peak;
		totals.secondsPlayed = row.seconds;
		week.set(row._id, row.week);
	}
	for (const row of joins) {
		entry(row._id).uniquePlayers = row.players;
	}
	return { last30, week };
}
