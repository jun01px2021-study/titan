// The best ranked times of an MvM mission and of each of its waves (#1483): the
// best on any titan.tf server and who has it, and each asked player's own.
// titan-mvm shows them before a wave, after it and in `!times`. Times only
// compare within one mission, team size and x1000 setting, and runs with the
// extended upgrade list only with each other.
import { plainPlayerName } from "@hype/contracts/colour-codes";
import {
	NovusMissionCompletionModel,
	NovusWaveModel,
	ProfileModel,
} from "@hype/db";
import type { MvmStarTimesResponse } from "@hype/game-contract";

import {
	exactMs,
	NOT_AFK,
	type SavedTime,
	sameGroup,
	type TimeField,
} from "./mvm-times";

type Bests = Pick<
	MvmStarTimesResponse,
	"best" | "bestMs" | "holders" | "mission" | "players"
>;

interface Best extends SavedTime {
	steamId: string;
}
interface WaveBest extends Best {
	wave: number;
}

/** The fastest row first; on the same time the older one keeps the record. */
const FASTEST_WAVE = { time: 1, playedAt: 1, _id: 1 } as const;
const FASTEST_RUN = { time: 1, completedAt: 1, _id: 1 } as const;

/** Values by wave as a list from wave 1 on, `none` for a wave without one. */
function byWave<T>(rows: readonly { value: T; wave: number }[], none: T): T[] {
	const list: T[] = [];
	for (const { value, wave } of rows) {
		while (list.length < wave) {
			list.push(none);
		}
		list[wave - 1] = value;
	}
	return list;
}

/** Each wave's best, in whole seconds and in milliseconds. */
const timesByWave = (rows: readonly WaveBest[]) => ({
	best: byWave(
		rows.map(({ time, wave }) => ({ value: Math.round(time), wave })),
		0
	),
	bestMs: byWave(
		rows.map((row) => ({ value: exactMs(row) ?? 0, wave: row.wave })),
		0
	),
});

/** The least time of a group, and the least of those known to the millisecond. */
const LEAST = {
	exactTime: { $min: { $cond: ["$exact", "$time", null] } },
	time: { $min: "$time" },
} as const;
const IS_EXACT = { $eq: ["$exactTime", "$time"] } as const;

/** Reads the best times; every query uses the ranked times' own index. */
async function readBests(field: TimeField, steamIds: readonly string[]) {
	const ranked = { ...sameGroup(field), ...NOT_AFK, unranked: "" };
	const won = { ...ranked, success: true };
	const asked = { steamId: { $in: [...steamIds] } };
	const [waves, ownWaves, mission, ownMissions] = await Promise.all([
		NovusWaveModel.aggregate<WaveBest>([
			{ $match: won },
			{ $sort: FASTEST_WAVE },
			{
				$group: {
					_id: "$wave",
					exact: { $first: "$exact" },
					steamId: { $first: "$steamId" },
					time: { $first: "$time" },
				},
			},
			{ $project: { _id: 0, exact: 1, steamId: 1, time: 1, wave: "$_id" } },
		]),
		NovusWaveModel.aggregate<WaveBest>([
			{ $match: { ...won, ...asked } },
			{
				$group: {
					_id: { steamId: "$steamId", wave: "$wave" },
					...LEAST,
				},
			},
			{
				$project: {
					_id: 0,
					exact: IS_EXACT,
					steamId: "$_id.steamId",
					time: 1,
					wave: "$_id.wave",
				},
			},
		]),
		NovusMissionCompletionModel.findOne(ranked, {
			_id: 0,
			exact: 1,
			steamId: 1,
			time: 1,
		})
			.sort(FASTEST_RUN)
			.lean<Best>(),
		NovusMissionCompletionModel.aggregate<Best>([
			{ $match: { ...ranked, ...asked } },
			{ $group: { _id: "$steamId", ...LEAST } },
			{ $project: { _id: 0, exact: IS_EXACT, steamId: "$_id", time: 1 } },
		]),
	]);
	return { mission, ownMissions, ownWaves, waves };
}

/** "Name", or "Name +2" for a team of three; "" for a player without a profile. */
async function holderNames(
	steamIds: readonly string[],
	teamSize: number
): Promise<(steamId: string) => string> {
	const profiles = await ProfileModel.find(
		{ steamId: { $in: [...new Set(steamIds)] } },
		{ _id: 0, name: 1, steamId: 1 }
	).lean<{ name?: string; steamId: string }[]>();
	const others = teamSize > 1 ? ` +${teamSize - 1}` : "";
	const names = new Map(
		profiles.map((p) => [p.steamId, plainPlayerName(p.name)])
	);
	return (steamId) => {
		const name = names.get(steamId);
		return name ? `${name}${others}` : "";
	};
}

export async function bestTimes(
	field: TimeField,
	steamIds: readonly string[]
): Promise<Bests> {
	const { mission, ownMissions, ownWaves, waves } = await readBests(
		field,
		steamIds
	);
	const holders = [...waves, ...(mission ? [mission] : [])];
	const nameOf = await holderNames(
		holders.map(({ steamId }) => steamId),
		field.teamSize
	);
	const missions = new Map(ownMissions.map((m) => [m.steamId, m]));
	const ranked = new Set(
		[...ownWaves, ...ownMissions].map(({ steamId }) => steamId)
	);
	return {
		...timesByWave(waves),
		holders: byWave(
			waves.map(({ steamId, wave }) => ({ value: nameOf(steamId), wave })),
			""
		),
		mission: {
			best: Math.round(mission?.time ?? 0),
			bestMs: (mission && exactMs(mission)) ?? 0,
			holder: mission ? nameOf(mission.steamId) : "",
		},
		players: [...ranked].map((steamId) => {
			const own = missions.get(steamId);
			return {
				...timesByWave(ownWaves.filter((w) => w.steamId === steamId)),
				mission: Math.round(own?.time ?? 0),
				missionMs: (own && exactMs(own)) ?? 0,
				steamId,
			};
		}),
	};
}
