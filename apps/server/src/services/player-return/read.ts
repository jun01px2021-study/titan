// The saved totals for the staff page /admin/retention (#2091). Reads
// player_return_days only, never the joins or the play time.
import {
	BACK_WINDOWS,
	dayAfter,
	type JoinLoading,
	type LauncherFilter,
	PLAYER_RETURN_SINCE,
	type PlayerReturn,
	type PlayerReturnCounts,
	type PlayerReturnQuery,
	type PlayerSegment,
	type ReferralWeek,
	windowOver,
} from "@hype/contracts/player-return";
import { utcWeek } from "@hype/contracts/utc-day";
import { GameServerModel, type mongoose, PlayerReturnDayModel } from "@hype/db";

import { publicServerName } from "../servers/costs";
import { liveHostnames } from "../servers/live-names";
import { medianOf } from "./count";
import { type DayReferrals, lastDay } from "./days";
import { type SeenServer, serverChoices } from "./server-names";

const MAX_MS = 5000;
/** The longest period, and a day of room. */
const MAX_DAYS = 366;
/** Far more servers and maps than a year has. */
const MAX_OPTIONS = 2000;

interface DayDoc {
	countedAt: Date;
	day: string;
	referrals?: DayReferrals | null;
}

interface Group extends PlayerReturnCounts {
	_id: { day: string; segment: PlayerSegment };
	joinsLeft: number;
	joinsRecorded: number;
	loads: number[][];
}

const LAUNCHER_VALUE: Record<LauncherFilter, boolean | null> = {
	no: false,
	unknown: null,
	yes: true,
};

function rowFilter(query: PlayerReturnQuery): Record<string, unknown> {
	return {
		...(query.server ? { "rows.serverId": query.server } : {}),
		...(query.mode ? { "rows.modes": query.mode } : {}),
		...(query.map ? { "rows.map": query.map } : {}),
		...(query.launcher
			? { "rows.launcher": LAUNCHER_VALUE[query.launcher] }
			: {}),
	};
}

const sum = (field: string) => ({ $sum: `$rows.${field}` });

const readGroups = (
	days: Record<string, unknown>,
	query: PlayerReturnQuery
): Promise<Group[]> => {
	const filter = rowFilter(query);
	const stages: mongoose.PipelineStage[] = [
		{ $match: days },
		{ $unwind: "$rows" },
		{ $match: filter },
		{
			$group: {
				_id: { day: "$day", segment: "$rows.segment" },
				back1: sum("back1"),
				back3: sum("back3"),
				back7: sum("back7"),
				connected: sum("connected"),
				gotIn: sum("gotIn"),
				joinsLeft: sum("joinsLeft"),
				joinsRecorded: sum("joinsRecorded"),
				loads: { $push: "$rows.loads" },
				played10: sum("played10"),
			},
		},
	];
	return PlayerReturnDayModel.aggregate<Group>(stages)
		.option({ maxTimeMS: MAX_MS })
		.exec();
};

interface Place {
	_id: { map: string; serverId: string };
	/** Null when no player was counted there. */
	first: string | null;
	last: string | null;
	modes: string[][];
	name: string;
}

/**
 * The day, when the row counts a player. Who only moved to the server later in
 * the day counts on their first one (count.ts), so such a day is null.
 */
const PLAYER_DAY = {
	$cond: [{ $gt: ["$rows.connected", 0] }, "$day", null],
};

/** Every server, map and mode of the days, whatever is filtered. */
async function readOptions(
	days: Record<string, unknown>
): Promise<PlayerReturn["options"]> {
	const places = await PlayerReturnDayModel.aggregate<Place>([
		{ $match: days },
		{ $sort: { day: 1 } },
		{ $unwind: "$rows" },
		{
			$group: {
				_id: { map: "$rows.map", serverId: "$rows.serverId" },
				first: { $min: PLAYER_DAY },
				last: { $max: PLAYER_DAY },
				modes: { $addToSet: "$rows.modes" },
				name: { $last: "$rows.serverName" },
			},
		},
		{ $limit: MAX_OPTIONS },
	]).option({ maxTimeMS: MAX_MS });
	const saved = new Map<string, SeenServer>();
	for (const { _id, first, last, name } of places) {
		const id = _id.serverId;
		if (id) {
			const other = saved.get(id);
			const counted = [other?.first, other?.last, first, last]
				.filter((day) => typeof day === "string")
				.sort();
			saved.set(id, {
				first: counted[0] ?? null,
				id,
				last: counted.at(-1) ?? null,
				name: name || other?.name || "",
			});
		}
	}
	const [servers, hostnames] = await Promise.all([
		GameServerModel.find({ _id: { $in: [...saved.keys()] } }, { alias: 1 })
			.limit(MAX_OPTIONS)
			.maxTimeMS(MAX_MS)
			.lean<{ _id: unknown; alias?: string | null }[]>(),
		liveHostnames(),
	]);
	const aliases = new Map(
		servers.map((server) => [String(server._id), server.alias])
	);
	const byName = (a: string, b: string) => a.localeCompare(b, "en");
	return {
		maps: [
			...new Set(places.flatMap(({ _id }) => (_id.map ? [_id.map] : []))),
		].sort(byName),
		modes: [...new Set(places.flatMap(({ modes }) => modes.flat()))].sort(
			byName
		),
		servers: serverChoices(
			[...saved.values()].map((server) => ({
				...server,
				name: publicServerName(
					aliases.get(server.id),
					hostnames.get(server.id) || server.name
				),
			}))
		),
	};
}

const loadingOf = (groups: readonly Group[]): JoinLoading => ({
	left: groups.reduce((total, group) => total + group.joinsLeft, 0),
	medianSeconds: medianOf(groups.flatMap((group) => group.loads.flat())),
	recorded: groups.reduce((total, group) => total + group.joinsRecorded, 0),
});

const countsOf = (group: Group | undefined): PlayerReturnCounts => ({
	back1: group?.back1 ?? 0,
	back3: group?.back3 ?? 0,
	back7: group?.back7 ?? 0,
	connected: group?.connected ?? 0,
	gotIn: group?.gotIn ?? 0,
	played10: group?.played10 ?? 0,
});

/** Referrals per week (Monday to Sunday), newest first. */
export function referralWeeks(days: readonly DayDoc[]): ReferralWeek[] {
	const weeks = new Map<string, ReferralWeek>();
	for (const { day, referrals } of days) {
		const week = utcWeek(new Date(`${day}T00:00:00Z`));
		const total = weeks.get(week) ?? {
			closed: 0,
			days: 0,
			invited: 0,
			paid: 0,
			waiting: 0,
			week,
		};
		total.days += 1;
		for (const field of ["closed", "invited", "paid", "waiting"] as const) {
			total[field] += referrals?.[field] ?? 0;
		}
		weeks.set(week, total);
	}
	return [...weeks.values()].sort((a, b) => b.week.localeCompare(a.week));
}

/** What /admin/retention shows for the last `query.days` days that are over. */
export async function playerReturn(
	query: PlayerReturnQuery,
	now = new Date()
): Promise<PlayerReturn> {
	const to = lastDay(now);
	const start = dayAfter(to, 1 - query.days);
	const from = start > PLAYER_RETURN_SINCE ? start : PLAYER_RETURN_SINCE;
	const range = { day: { $gte: from, $lte: to } };
	const [saved, groups, options] = await Promise.all([
		PlayerReturnDayModel.find(range, {
			_id: 0,
			countedAt: 1,
			day: 1,
			referrals: 1,
		})
			.sort({ day: 1 })
			.limit(MAX_DAYS)
			.maxTimeMS(MAX_MS)
			.lean<DayDoc[]>(),
		readGroups(range, query),
		readOptions(range),
	]);
	const groupOf = (day: string, segment: PlayerSegment) =>
		groups.find(({ _id }) => _id.day === day && _id.segment === segment);
	const segmentOf = (segment: PlayerSegment) =>
		groups.filter(({ _id }) => _id.segment === segment);
	return {
		days: saved.map(({ countedAt, day }) => {
			const fresh = groupOf(day, "new");
			const known = groupOf(day, "returning");
			const [back1, back3, back7] = BACK_WINDOWS.map((window) =>
				windowOver(day, window, countedAt)
			) as [boolean, boolean, boolean];
			return {
				complete: { back1, back3, back7 },
				day,
				loading: {
					new: loadingOf(fresh ? [fresh] : []),
					returning: loadingOf(known ? [known] : []),
				},
				players: { new: countsOf(fresh), returning: countsOf(known) },
			};
		}),
		from,
		loading: {
			new: loadingOf(segmentOf("new")),
			returning: loadingOf(segmentOf("returning")),
		},
		options,
		referrals: referralWeeks(saved),
		to,
		updatedAt: saved.at(-1)?.countedAt.toISOString() ?? null,
	};
}
