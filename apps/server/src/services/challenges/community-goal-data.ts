// What the weekly community goal is made of (#1284): the players of the last
// weeks on the servers and maps where the contract counts, and what helpers
// did in its past weeks. One reader serves the new week and the staff page.
import type { PlannedCommunityGoal } from "@hype/contracts/community-goals";
import {
	CommunityChallengeContributionModel,
	CommunityChallengeWeekModel,
	GameCommunityLawModel,
	GamePresenceModel,
	GameServerModel,
	type mongoose,
} from "@hype/db";
import type { LawFilter, MapRule } from "@hype/game-contract";

import { gameFit, serverModes } from "../game/challenges-contracts/game-fit";
import { filterOf } from "../game/challenges-contracts/law";

import {
	type GoalData,
	goalNumbers,
	MIN_HELPERS,
	type PastWeek,
	planGoal,
} from "./community-goal";

type Id = mongoose.Types.ObjectId;

/** What a contract must be read with to plan its goal and name it. */
export const GOAL_FIELDS = {
	fixedGoal: 1,
	name: 1,
	points: 1,
	sharePercent: 1,
} as const;

const DAY = 86_400_000;
const WEEK = 7 * DAY;
/** Past weeks a number is averaged over. */
const PAST_WEEKS = 3;
/** Weeks before a new one that say what a normal week is. */
const TYPICAL_WEEKS = 4;
/** Days a week must run before its own start says what players do. */
const START_DAYS = 1;
/** Play sessions are kept 90 days after they end. */
const SESSIONS_KEPT = 90 * DAY;

interface PlayedRow {
	map: string;
	serverId: string;
	steamId: string;
}

interface Law {
	filter: LawFilter;
	module: string;
}

interface WeekRow {
	_id: Id;
	challengeId: Id;
	expiresAt: Date;
	progress: number;
	startedAt: Date;
	week: number;
}

/** Who played where between two moments, each player once per server and map. */
async function playedBetween(
	servers: readonly Id[],
	from: Date,
	to: Date
): Promise<PlayedRow[]> {
	const rows = await GamePresenceModel.aggregate<{
		_id: { map: string; serverId: Id; steamId: string };
	}>([
		{
			$match: {
				$or: [{ endedAt: null }, { endedAt: { $gte: from } }],
				lastSeenAt: { $gte: from },
				serverId: { $in: servers },
				startedAt: { $lt: to },
			},
		},
		{
			$group: {
				_id: { map: "$map", serverId: "$serverId", steamId: "$steamId" },
			},
		},
	]);
	return rows.map(({ _id }) => ({
		map: _id.map ?? "",
		serverId: String(_id.serverId),
		steamId: _id.steamId,
	}));
}

function mapMatches(rule: MapRule, map: string): boolean {
	const have = rule.caseSensitive ? map : map.toLowerCase();
	const want = rule.caseSensitive ? rule.pattern : rule.pattern.toLowerCase();
	return rule.match === "exact" ? have === want : have.includes(want);
}

/** May the contract count on this map? A rule for one wave still can. */
function mapCounts(filter: LawFilter, map: string): boolean {
	const any = filter.maps?.any ?? [];
	const none = (filter.maps?.none ?? []).filter((r) => r.wave === undefined);
	return (
		(any.length === 0 || any.some((rule) => mapMatches(rule, map))) &&
		!none.some((rule) => mapMatches(rule, map))
	);
}

/** Unique players of these rows where the contract can count. */
function playersOf(
	rows: readonly PlayedRow[],
	law: Law,
	tags: ReadonlyMap<string, readonly string[]>
): number {
	const counts = new Map<string, boolean>();
	const players = new Set<string>();
	for (const { map, serverId, steamId } of rows) {
		const place = `${serverId} ${map}`;
		let ok = counts.get(place);
		if (ok === undefined) {
			const modes = serverModes(tags.get(serverId) ?? [], map);
			ok =
				mapCounts(law.filter, map) &&
				gameFit(law.filter, law.module, modes) !== "elsewhere";
			counts.set(place, ok);
		}
		if (ok) {
			players.add(steamId);
		}
	}
	return players.size;
}

const daysOf = (from: Date, to: Date) => (to.getTime() - from.getTime()) / DAY;

/** Weeks that were over at `at`, newest first, that anyone helped in. */
const finishedWeeks = (at: Date): Promise<WeekRow[]> =>
	CommunityChallengeWeekModel.find(
		{ expiresAt: { $lte: at }, progress: { $gt: 0 } },
		{ challengeId: 1, expiresAt: 1, progress: 1, startedAt: 1, week: 1 }
	)
		.sort({ week: -1 })
		.lean<WeekRow[]>()
		.exec();

async function helpersOf(weekIds: readonly Id[]): Promise<Map<string, number>> {
	const rows = await CommunityChallengeContributionModel.aggregate<{
		_id: Id;
		helpers: number;
	}>([
		{ $match: { points: { $gt: 0 }, weekId: { $in: weekIds } } },
		{ $group: { _id: "$weekId", helpers: { $sum: 1 } } },
	]);
	return new Map(rows.map((r) => [String(r._id), r.helpers]));
}

/** Where every contract counts, and the servers that count. */
async function readPlaces() {
	const [laws, servers] = await Promise.all([
		GameCommunityLawModel.find(
			{},
			{ challengeId: 1, filter: 1, module: 1 }
		).lean(),
		GameServerModel.find({ trust: "official" }, { tags: 1 }).lean(),
	]);
	const known = new Map<string, Law>(
		laws.map((l) => [
			String(l.challengeId),
			{ filter: filterOf({ filter: l.filter }), module: l.module },
		])
	);
	const anywhere: Law = { filter: { v: 1 }, module: "" };
	return {
		lawOf: (id: Id) => known.get(String(id)) ?? anywhere,
		serverIds: servers.map((s) => s._id),
		tags: new Map(servers.map((s) => [String(s._id), s.tags ?? []])),
	};
}

/**
 * The numbers for a week of each of these contracts that starts at `at` and
 * runs until `until`. Only what was known at `at` counts, so a second run for
 * the same week gives the same goal.
 */
export async function readGoalData(
	challengeIds: readonly Id[],
	at: Date,
	until: Date
): Promise<Map<string, GoalData>> {
	const [weeks, { lawOf, serverIds, tags }] = await Promise.all([
		finishedWeeks(at),
		readPlaces(),
	]);
	const recent = weeks.slice(0, PAST_WEEKS);
	const kept = at.getTime() - SESSIONS_KEPT;
	const isRecent = (w: WeekRow) => w.startedAt.getTime() >= kept;
	// Weeks of the old site, years back, only tell while no recent one does.
	const sameOf = (id: Id) => {
		const all = weeks.filter((w) => String(w.challengeId) === String(id));
		const latest = all.filter(isRecent);
		return (latest.length > 0 ? latest : all).slice(0, PAST_WEEKS);
	};
	const used = new Map(
		[...recent, ...challengeIds.flatMap(sameOf)].map((w) => [String(w._id), w])
	);

	const measured = [...used.values()].filter(isRecent);
	const before = Array.from({ length: TYPICAL_WEEKS }, (_, i) => ({
		from: new Date(at.getTime() - (i + 1) * WEEK),
		to: new Date(at.getTime() - i * WEEK),
	}));
	const [helpers, beforeRows, measuredRows] = await Promise.all([
		helpersOf([...used.values()].map((w) => w._id)),
		Promise.all(before.map((w) => playedBetween(serverIds, w.from, w.to))),
		Promise.all(
			measured.map((w) => playedBetween(serverIds, w.startedAt, w.expiresAt))
		),
	]);
	const rowsOf = new Map(
		measured.map((w, i) => [String(w._id), measuredRows[i] ?? []])
	);

	const pastWeek = (w: WeekRow): PastWeek => {
		const rows = rowsOf.get(String(w._id));
		return {
			days: daysOf(w.startedAt, w.expiresAt),
			helpers: helpers.get(String(w._id)) ?? 0,
			players: rows ? playersOf(rows, lawOf(w.challengeId), tags) : null,
			points: w.progress,
			week: w.week,
		};
	};
	return new Map(
		challengeIds.map((id) => {
			const law = lawOf(id);
			const seen = beforeRows.map((rows) => playersOf(rows, law, tags));
			// Weeks without anyone are from before the servers reported players.
			const normal = seen.filter((count) => count > 0);
			return [
				String(id),
				{
					days: daysOf(at, until),
					players: seen[0] ?? 0,
					recent: recent.map(pastWeek),
					same: sameOf(id).map(pastWeek),
					typicalPlayers:
						normal.reduce((a, b) => a + b, 0) / Math.max(1, normal.length),
				},
			];
		})
	);
}

/** The goal of one contract for the week from `at` until `until`. */
export async function planWeekGoal(
	contract: { _id: Id } & Parameters<typeof planGoal>[0],
	at: Date,
	until: Date
): Promise<PlannedCommunityGoal> {
	const data = await readGoalData([contract._id], at, until);
	return planGoal(contract, data.get(String(contract._id)) as GoalData);
}

/**
 * The goal a running week would reach if it goes on as it began, for a
 * contract that no past week tells about; null while too little is known.
 */
export async function planFromStart(
	week: WeekRow,
	now: Date
): Promise<PlannedCommunityGoal | null> {
	const elapsed = daysOf(week.startedAt, now);
	if (elapsed < START_DAYS) {
		return null;
	}
	const helpers = (await helpersOf([week._id])).get(String(week._id)) ?? 0;
	if (helpers < MIN_HELPERS) {
		return null;
	}
	const { lawOf, serverIds, tags } = await readPlaces();
	const rows = await playedBetween(serverIds, week.startedAt, now);
	const players = Math.max(
		helpers,
		playersOf(rows, lawOf(week.challengeId), tags)
	);
	const start = {
		days: elapsed,
		helpers,
		players,
		points: week.progress,
		week: week.week,
	};
	const numbers = goalNumbers({
		days: daysOf(week.startedAt, week.expiresAt),
		players,
		recent: [],
		same: [start],
		typicalPlayers: players,
	});
	return numbers && { goal: numbers.goal, numbers, source: "start" };
}
