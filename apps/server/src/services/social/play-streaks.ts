// Who is on a play streak right now: the fire behind avatars across the site.
//
// One list for everybody instead of a streak on every player reference. A
// streak is counted as on the profile (the year of play, profile-activity.ts)
// by the rule in @hype/contracts/play-streak (#859): a day with play adds a
// day, a missed day takes one day off, UTC. Today counts once played.
// Private profiles are left out: their play is nobody's business.
//
// A player who stopped a while ago can still be on a streak, so the whole
// year is read. Days before today never change, so that read happens once a
// UTC day (streaksBeforeToday); every 5 minutes only today's play is read.
import { playStreak } from "@hype/contracts/play-streak";
import { ACTIVITY_GRAPH_DAYS, type PlayStreaks } from "@hype/contracts/social";
import { ProfileModel, ServerDisconnectModel } from "@hype/db";

import { cached, STALE_MS } from "../stats/cache";

const DAY_MS = 86_400_000;
const CACHE_MS = 5 * 60_000;
/** One day of play is no streak yet (no fire at 1 day, streak-tiers.ts). */
const MIN_DAYS = 2;

const midnight = (now: Date) =>
	Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

/**
 * Each player's streak at the start of the UTC day `today` (midnight), from
 * the year of play before it: what today's play builds on. Players at 0 are
 * left out.
 */
export async function streaksBeforeToday(
	today: number
): Promise<Map<string, number>> {
	const oldest = today - (ACTIVITY_GRAPH_DAYS - 1) * DAY_MS;
	const rows = await ServerDisconnectModel.aggregate<{
		_id: string;
		days: number[];
	}>([
		{
			$match: {
				createdAt: { $gte: new Date(oldest), $lt: new Date(today) },
				sessionTime: { $gt: 0 },
			},
		},
		{
			$group: {
				_id: {
					day: {
						$floor: { $divide: [{ $toLong: "$createdAt" }, DAY_MS] },
					},
					steamId: "$steamId",
				},
			},
		},
		{ $group: { _id: "$_id.steamId", days: { $push: "$_id.day" } } },
	]).allowDiskUse(true);
	const day = today / DAY_MS;
	const streaks = new Map<string, number>();
	for (const row of rows) {
		const { current } = playStreak(row.days, day);
		if (current > 0) {
			streaks.set(row._id, current);
		}
	}
	return streaks;
}

/** The streaks at `now`, by SteamID64, on top of the streaks before today. */
export async function countPlayStreaks(
	now = new Date(),
	before?: Promise<Map<string, number>>
): Promise<PlayStreaks> {
	const today = midnight(now);
	const [base, playedToday] = await Promise.all([
		before ?? streaksBeforeToday(today),
		ServerDisconnectModel.distinct("steamId", {
			createdAt: { $gte: new Date(today), $lt: new Date(today + DAY_MS) },
			sessionTime: { $gt: 0 },
		}),
	]);
	const playing = new Set(playedToday.map(String));
	const lit = new Map<string, number>();
	for (const [steamId, days] of base) {
		const streak = days + (playing.has(steamId) ? 1 : 0);
		if (streak >= MIN_DAYS) {
			lit.set(steamId, streak);
		}
	}
	const visible = await ProfileModel.find({
		"settings.privateProfile": { $ne: true },
		steamId: { $in: [...lit.keys()] },
	})
		.select("steamId")
		.lean();
	const streaks: Record<string, number> = {};
	for (const { steamId } of visible) {
		const days = steamId ? lit.get(steamId) : undefined;
		if (steamId && days) {
			streaks[steamId] = days;
		}
	}
	return { streaks };
}

interface Base {
	today: number;
	value: Promise<Map<string, number>>;
}

/** The streaks before today, read once per UTC day (see streaksBeforeToday). */
let base: Base | null = null;

function baseFor(today: number): Promise<Map<string, number>> {
	if (base?.today === today) {
		return base.value;
	}
	const entry: Base = { today, value: streaksBeforeToday(today) };
	base = entry;
	entry.value.catch(() => {
		// A failed read is tried again on the next refresh.
		if (base === entry) {
			base = null;
		}
	});
	return entry.value;
}

/**
 * GET /api/social/streaks: the same list for everybody, at most 5 minutes
 * old. Just after UTC midnight the last list is still served while the new
 * day's year of play is read.
 */
export const playStreaks = (): Promise<PlayStreaks> =>
	cached(
		"social:play-streaks",
		CACHE_MS,
		() => {
			const now = new Date();
			return countPlayStreaks(now, baseFor(midnight(now)));
		},
		STALE_MS
	);
