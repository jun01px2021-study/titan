// MvM star times (#1483): how fast a mission and each of its waves must be for
// 2 to 5 stars. They are worked out from the robots of the loaded mission file,
// which the game server sends, and from the recorded ranked clears of the same
// mission, team size and x1000 setting (mvmStarPlan in @hype/game-contract has
// the rules). `NovusStarTimes` keeps both. Without either a mission has no star
// times, and nothing shows. Runs that finished before their mission had star
// times are rated later by ./mvm-rate-again.ts.
import {
	type mongoose,
	NovusMissionCompletionModel,
	NovusStarTimesModel,
	NovusWaveModel,
} from "@hype/db";
import {
	clearedStarTimes,
	MVM_RATING,
	type MvmLoad,
	type MvmStarPlan,
	type MvmStars,
	type MvmStarTimes,
	type MvmStarTimesBody,
	type MvmStarTimesResponse,
	mvmStarPlan,
	mvmStars,
	stepStarTimes,
} from "@hype/game-contract";

import type { EventCtx } from "../core/registry";
import { utcDay } from "./common";
import type { TimeField } from "./mvm-times";

const STORED = { _id: 0, clears: 1, day: 1, load: 1, times: 1 } as const;

interface Stored {
	clears: number;
	day: string;
	load?: MvmLoad;
	times: number[];
}

/** What a game server says about the loaded mission. */
interface Loaded {
	load?: MvmLoad;
	mods?: readonly string[];
}

const keyOf = ({ map, popfile, teamSize, x1000 }: TimeField): TimeField => ({
	map,
	popfile,
	teamSize,
	x1000,
});

const asTimes = (stored: Stored | null): MvmStarTimes | null =>
	stored?.times.length === 4 ? (stored.times as MvmStarTimes) : null;

function readStored(
	field: TimeField,
	session?: mongoose.ClientSession
): Promise<Stored | null> {
	return NovusStarTimesModel.findOne(keyOf(field), STORED)
		.session(session ?? null)
		.lean<Stored>();
}

/** Clears are runs without modifiers: with any on, only the robots count. */
function planFrom(
	field: TimeField,
	stored: Stored | null,
	{ load, mods = [] }: Loaded
): MvmStarPlan | null {
	const { teamSize, x1000 } = field;
	return mvmStarPlan({
		cleared: mods.length > 0 ? null : asTimes(stored),
		clears: stored?.clears ?? 0,
		load: load ?? stored?.load ?? null,
		team: { mods, teamSize, x1000 },
	});
}

/** The star times a run is rated with, or null while there are none. */
export async function starPlanOf(
	field: TimeField,
	loaded: Loaded = {},
	session?: mongoose.ClientSession
): Promise<MvmStarPlan | null> {
	return planFrom(field, await readStored(field, session), loaded);
}

/** The stars of a won wave, and the star times they come from. */
export async function rateWave(
	ctx: EventCtx,
	field: TimeField,
	p: Loaded & {
		durationSec: number;
		success: boolean;
		unranked?: string;
		wave: number;
	}
): Promise<{ stars: MvmStars | null; times: MvmStarTimes | null }> {
	if (p.unranked === undefined) {
		return { stars: null, times: null }; // a plugin from before the ranked rules
	}
	const plan = await starPlanOf(field, p, ctx.session);
	const times = plan?.waves[p.wave - 1] ?? null;
	return {
		stars: times && p.success ? mvmStars(p.durationSec, times) : null,
		times,
	};
}

/** Numbers by wave as a list from wave 1 on, 0 for a wave without one. */
function byWave(rows: readonly { time: number; wave: number }[]): number[] {
	const list: number[] = [];
	for (const { time, wave } of rows) {
		while (list.length < wave) {
			list.push(0);
		}
		list[wave - 1] = time;
	}
	return list;
}

/** The best ranked time of each wave: the server's, and those of `steamIds`. */
async function bestWaves(field: TimeField, steamIds: readonly string[]) {
	const ranked = {
		...keyOf(field),
		extendedUpgrades: { $ne: true },
		success: true,
		unranked: "",
	};
	const [all, own] = await Promise.all([
		NovusWaveModel.aggregate<{ _id: number; time: number }>([
			{ $match: ranked },
			{ $group: { _id: "$wave", time: { $min: "$time" } } },
		]),
		NovusWaveModel.aggregate<{
			_id: { steamId: string; wave: number };
			time: number;
		}>([
			{ $match: { ...ranked, steamId: { $in: [...steamIds] } } },
			{
				$group: {
					_id: { steamId: "$steamId", wave: "$wave" },
					time: { $min: "$time" },
				},
			},
		]),
	]);
	const waves = new Map<string, { time: number; wave: number }[]>();
	for (const { _id, time } of own) {
		const list = waves.get(_id.steamId) ?? [];
		list.push({ time, wave: _id.wave });
		waves.set(_id.steamId, list);
	}
	return {
		best: byWave(all.map(({ _id, time }) => ({ time, wave: _id }))),
		players: [...waves].map(([steamId, list]) => ({
			best: byWave(list),
			steamId,
		})),
	};
}

/**
 * `POST /mvm/star-times`: the star times and best times of the loaded mission,
 * before and while it is played. Keeps what the mission file has, for the runs
 * that are rated later.
 */
export async function readStarTimes(
	body: MvmStarTimesBody
): Promise<MvmStarTimesResponse> {
	const field = keyOf(body);
	if (body.load && body.mods.length === 0) {
		await NovusStarTimesModel.updateOne(
			field,
			{ $set: { load: body.load } },
			{ upsert: true }
		);
	}
	const [stored, best] = await Promise.all([
		readStored(field),
		bestWaves(field, body.players),
	]);
	const plan = planFrom(field, stored, body);
	return {
		...best,
		clears: stored?.clears ?? 0,
		times: plan?.times ?? [],
		waves: plan?.waves ?? [],
	};
}

interface ClearedField {
	_id: TimeField;
	/** Seconds of each ranked clear. */
	clears: number[];
}

/**
 * Works out again what the recorded ranked clears ask for. A run counts once,
 * however many players it had; runs with the extended upgrade list never. With
 * enough clears the times change at most once per UTC day.
 */
export async function updateStarTimes(
	now = new Date()
): Promise<{ missions: number; updated: number }> {
	const day = utcDay(now);
	const fields = await NovusMissionCompletionModel.aggregate<ClearedField>([
		{ $match: { extendedUpgrades: { $ne: true }, unranked: "" } },
		{
			$group: {
				_id: {
					map: "$map",
					popfile: "$popfile",
					sessionId: "$sessionId",
					teamSize: "$teamSize",
					x1000: "$x1000",
				},
				time: { $min: "$time" },
			},
		},
		{
			$group: {
				_id: {
					map: "$_id.map",
					popfile: "$_id.popfile",
					teamSize: "$_id.teamSize",
					x1000: "$_id.x1000",
				},
				clears: { $push: "$time" },
			},
		},
	]).allowDiskUse(true);
	let updated = 0;
	for (const { _id, clears } of fields) {
		const target = clearedStarTimes(clears);
		if (!target) {
			continue;
		}
		const key = keyOf(_id);
		// biome-ignore lint/performance/noAwaitInLoops: one mission after the other keeps the job light
		const before = await readStored(key);
		const known =
			(before?.clears ?? 0) >= MVM_RATING.clearsNeeded ? asTimes(before) : null;
		const same = before?.clears === clears.length && !known;
		if (same || (known && before && before.day >= day)) {
			continue;
		}
		const times = known ? stepStarTimes(known, target) : target;
		await NovusStarTimesModel.updateOne(
			key,
			{ $set: { clears: clears.length, day, times } },
			{ upsert: true }
		);
		updated += 1;
	}
	return { missions: fields.length, updated };
}
