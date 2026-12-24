// The server and the classes of MvM runs from before #1893. Their rows do not
// name the server, but the event that saved a wave does, as long as it is kept.
// The classes of a finished run are the ones its waves were saved with.
// Run once by scripts/backfill-mission-runs.ts; a second run finds nothing new.
import {
	GameEventModel,
	mongoose,
	NovusMissionCompletionModel,
	NovusWaveModel,
} from "@hype/db";

import { classesByPlayer } from "../game/presentation-gamemodes/mvm-times";

type Id = mongoose.Types.ObjectId;

/** Runs looked at in one go. */
const BATCH = 500;
const DAY_MS = 86_400_000;
/** Events are kept for less than this. */
const EVENT_DAYS = 90;

const HEX_ID = /^[a-f0-9]{24}$/;

/** The server of each game that has a kept wave event. */
async function serversOfGames(now: Date): Promise<Map<string, Id>> {
	const rows = await GameEventModel.aggregate<{ _id: unknown; server: Id }>([
		{
			$match: {
				class: "progress",
				receivedAt: { $gte: new Date(now.getTime() - EVENT_DAYS * DAY_MS) },
				status: "applied",
				type: "mvm.wave",
			},
		},
		{ $group: { _id: "$result.sessionId", server: { $first: "$serverId" } } },
	]);
	return new Map(
		rows.flatMap(({ _id, server }) =>
			typeof _id === "string" && HEX_ID.test(_id)
				? [[_id, server] as const]
				: []
		)
	);
}

export interface FilledRuns {
	/** Rows of finished runs that got their classes. */
	classes: number;
	/** Rows of finished runs that got their server. */
	runServers: number;
	/** Rows of waves that got their server. */
	waveServers: number;
}

/** The rows of one game that have no server yet, filled or only counted. */
async function fillServer(game: string, serverId: Id, write: boolean) {
	const rows = {
		serverId: null,
		sessionId: new mongoose.Types.ObjectId(game),
	} as const;
	if (!write) {
		return await Promise.all([
			NovusMissionCompletionModel.countDocuments(rows),
			NovusWaveModel.countDocuments(rows),
		]);
	}
	const [runs, waves] = await Promise.all([
		NovusMissionCompletionModel.updateMany(rows, { $set: { serverId } }),
		NovusWaveModel.updateMany(rows, { $set: { serverId } }),
	]);
	return [runs.modifiedCount, waves.modifiedCount] as const;
}

async function fillServers(write: boolean, now: Date) {
	let runServers = 0;
	let waveServers = 0;
	for (const [game, serverId] of await serversOfGames(now)) {
		// biome-ignore lint/performance/noAwaitInLoops: one game at a time, to stay light on the database
		const [runs, waves] = await fillServer(game, serverId, write);
		runServers += runs;
		waveServers += waves;
	}
	return { runServers, waveServers };
}

interface RunRow {
	_id: Id;
	sessionId: Id;
	steamId: string;
}

/** The classes of these rows, from the waves of their games. */
async function classesOfRows(rows: readonly RunRow[]) {
	const waves = await NovusWaveModel.find(
		{ sessionId: { $in: rows.map((row) => row.sessionId) } },
		{ _id: 0, class: 1, classes: 1, sessionId: 1, steamId: 1 }
	).lean<
		{ class?: number; classes?: number[]; sessionId: Id; steamId: string }[]
	>();
	// A player's classes are per game.
	const played = classesByPlayer(
		waves.map((wave) => ({
			...wave,
			steamId: `${wave.sessionId}:${wave.steamId}`,
		}))
	);
	return rows.flatMap((row) => {
		const classes = played.get(`${row.sessionId}:${row.steamId}`);
		return classes ? [{ _id: row._id, classes }] : [];
	});
}

/** The next rows without classes after `last`; the last one of them, if any. */
async function fillClassBatch(last: Id | null, write: boolean) {
	const rows = await NovusMissionCompletionModel.find(
		{
			...(last ? { _id: { $gt: last } } : {}),
			classes: null,
			map: { $gt: "" },
			sessionId: { $type: "objectId" },
		},
		{ sessionId: 1, steamId: 1 }
	)
		.sort({ _id: 1 })
		.limit(BATCH)
		.lean<RunRow[]>();
	const known = await classesOfRows(rows);
	if (write && known.length > 0) {
		await NovusMissionCompletionModel.bulkWrite(
			known.map(({ _id, classes }) => ({
				updateOne: { filter: { _id }, update: { $set: { classes } } },
			}))
		);
	}
	return { filled: known.length, last: rows.at(-1)?._id ?? null };
}

async function fillClasses(write: boolean): Promise<number> {
	let filled = 0;
	let last: Id | null = null;
	do {
		// biome-ignore lint/performance/noAwaitInLoops: each batch starts after the one before it
		const batch: { filled: number; last: Id | null } = await fillClassBatch(
			last,
			write
		);
		filled += batch.filled;
		({ last } = batch);
	} while (last);
	return filled;
}

/** Fills what is missing; with `write` false it only counts. */
export async function fillMissionRuns(
	write: boolean,
	now = new Date()
): Promise<FilledRuns> {
	const servers = await fillServers(write, now);
	return { ...servers, classes: await fillClasses(write) };
}
