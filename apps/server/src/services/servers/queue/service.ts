// The server queue (#510). An open page asks "check" every few seconds: that
// keeps the player's place, matches everybody who can go (./rules.ts) and
// tells the player where to connect. No job runs: a queue nobody looks at has
// nobody to connect.
import { randomUUID } from "node:crypto";
import type {
	ServerQueueJoinInput,
	ServerQueueMatch,
	ServerQueueState,
} from "@hype/contracts/server-queue";
import {
	GameServerModel,
	mongoose,
	ServerQueueLockModel,
	ServerQueueModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { HttpError } from "../../../lib/http";
import { logEvent } from "../../../lib/request-log";
import { partyOf } from "./party";
import {
	alreadyPlaying,
	matchEnd,
	planMatches,
	type QueueRow,
	type QueueServer,
	waitingInfo,
} from "./rules";
import { loadQueueServers } from "./world";

type ObjectId = mongoose.Types.ObjectId;
type Servers = ReadonlyMap<string, QueueServer>;

/** A place is kept this long: TF2 may have to start first. */
export const QUEUE_RESERVE_MS = 240_000;
const LOCK_KEY = "match";

export interface QueuePlayer {
	steamId: string;
	userId: ObjectId;
}

interface StoredRow extends QueueRow {
	title: string;
}

const IDLE: ServerQueueState = {
	joinedAt: null,
	match: null,
	needed: 0,
	party: 0,
	state: "idle",
	title: "",
	waitingFor: "players",
};

const idOrNull = (id: unknown) => (id ? String(id) : null);

async function loadRows(
	session?: mongoose.ClientSession
): Promise<StoredRow[]> {
	const rows = await ServerQueueModel.find()
		.session(session ?? null)
		.lean();
	return rows.map((row) => ({
		joinedAt: row.joinedAt,
		matchId: row.matchId ?? null,
		partyId: idOrNull(row.partyId),
		partyLeader: row.partyLeader ?? null,
		reservedUntil: row.reservedUntil ?? null,
		seenAt: row.seenAt,
		serverId: idOrNull(row.serverId),
		serverIds: row.serverIds.map(String),
		steamId: row.steamId,
		title: row.title,
	}));
}

const WAITING = { matchId: null, reservedUntil: null, serverId: null } as const;

/** The document every matching writes, made once. */
async function ensureLock(): Promise<void> {
	try {
		await ServerQueueLockModel.updateOne(
			{ key: LOCK_KEY },
			{ $setOnInsert: { version: 0 } },
			{ upsert: true }
		);
	} catch (error) {
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
	}
}

/** Gives everybody who can go a place on a server. One matching at a time. */
async function matchWaiting(servers: Servers, now: Date): Promise<void> {
	// Most checks match nobody: they read once and take no lock.
	if (planMatches(servers, await loadRows(), now).length === 0) {
		return;
	}
	await ensureLock();
	const made = await withTransaction(
		async (session) => {
			await ServerQueueLockModel.updateOne(
				{ key: LOCK_KEY },
				{ $inc: { version: 1 } },
				{ session }
			);
			const matches = planMatches(servers, await loadRows(session), now).map(
				(match) => ({ ...match, matchId: randomUUID() })
			);
			for (const { matchId, serverId, steamIds } of matches) {
				// biome-ignore lint/performance/noAwaitInLoops: one session runs one write at a time
				await ServerQueueModel.updateMany(
					{ matchId: null, steamId: { $in: steamIds } },
					{
						$set: {
							matchId,
							reservedUntil: new Date(now.getTime() + QUEUE_RESERVE_MS),
							serverId: new mongoose.Types.ObjectId(serverId),
						},
					},
					{ session }
				);
			}
			return matches;
		},
		{ maxRetries: 20 }
	);
	if (made.length > 0) {
		logEvent("info", {
			action: "servers.queue.match",
			matches: made.map(({ matchId, serverId, steamIds }) => ({
				matchId,
				players: steamIds.length,
				serverId,
			})),
		});
	}
}

const matchOf = (
	row: StoredRow,
	server: QueueServer | null | undefined
): ServerQueueMatch => ({
	connectUrl: server?.connectUrl ?? "",
	id: row.matchId ?? "",
	map: server?.map ?? "",
	reservedUntil: (row.reservedUntil ?? row.seenAt).toISOString(),
	server: server?.name ?? row.title,
});

/** How `steamId` stands in the queue. Reads only. */
function stateOf(
	rows: readonly StoredRow[],
	servers: Servers,
	steamId: string,
	now: Date
): ServerQueueState {
	const found = rows.find((one) => one.steamId === steamId);
	if (!found) {
		return IDLE;
	}
	// They ask right now, so they count, however long their page was closed.
	const row = { ...found, seenAt: now };
	const base = {
		...IDLE,
		joinedAt: row.joinedAt.toISOString(),
		title: row.title,
	};
	const server = servers.get(row.serverId ?? "");
	if (row.matchId && server) {
		return {
			...base,
			match: matchOf(row, server),
			party: 1,
			state: "matched",
		};
	}
	const everyone = rows.map((one) => (one === found ? row : one));
	return {
		...base,
		...waitingInfo(servers, everyone, steamId, now),
		state: "waiting",
	};
}

export async function readQueue(
	player: QueuePlayer,
	now = new Date()
): Promise<ServerQueueState> {
	if (!(await ServerQueueModel.exists({ userId: player.userId }))) {
		return IDLE;
	}
	const [rows, servers] = await Promise.all([
		loadRows(),
		loadQueueServers(now),
	]);
	return stateOf(rows, servers, player.steamId, now);
}

/** Takes the player out: on their server, or too late. Said once. */
async function finish(
	player: QueuePlayer,
	row: StoredRow,
	state: "arrived" | "expired",
	server: QueueServer | null | undefined,
	now: Date
): Promise<ServerQueueState> {
	await ServerQueueModel.deleteOne({
		matchId: row.matchId,
		userId: player.userId,
	});
	logEvent("info", {
		action: `servers.queue.${state}`,
		matchId: row.matchId,
		serverId: server?.id ?? row.serverId,
		waitedSeconds: Math.round((now.getTime() - row.joinedAt.getTime()) / 1000),
	});
	return { ...IDLE, match: matchOf(row, server), state, title: row.title };
}

/** Back to waiting, at the old place: the server went down or filled up. */
async function requeue(player: QueuePlayer, row: StoredRow): Promise<void> {
	await ServerQueueModel.updateOne(
		{ matchId: row.matchId, userId: player.userId },
		{ $set: WAITING }
	);
	logEvent("info", {
		// The same request may match them again and take over `action`.
		action: "servers.queue.requeue",
		lostMatchId: row.matchId,
		lostServerId: row.serverId,
	});
}

/** The open page's question: keeps the place, matches, answers. */
export async function checkQueue(
	player: QueuePlayer,
	now = new Date()
): Promise<ServerQueueState> {
	const { steamId, userId } = player;
	const seen = await ServerQueueModel.updateOne(
		{ userId },
		{ $set: { seenAt: now } }
	);
	if (seen.matchedCount === 0) {
		return IDLE;
	}
	const servers = await loadQueueServers(now);
	const row = (await loadRows()).find((one) => one.steamId === steamId);
	if (!row) {
		return IDLE;
	}
	const joined = alreadyPlaying(row, servers);
	if (joined) {
		return await finish(player, row, "arrived", joined, now);
	}
	if (row.matchId) {
		const end = matchEnd(row, servers, now);
		if (end === "arrived" || end === "expired") {
			const server = servers.get(row.serverId ?? "");
			return await finish(player, row, end, server, now);
		}
		if (end === "lost") {
			await requeue(player, row);
		}
	}
	await matchWaiting(servers, now);
	return stateOf(await loadRows(), servers, steamId, now);
}

/** Joins the queue, or changes what the player queues for. */
export async function joinQueue(
	player: QueuePlayer,
	{ serverIds, title }: ServerQueueJoinInput,
	now = new Date()
): Promise<ServerQueueState> {
	const [listed, party] = await Promise.all([
		GameServerModel.find({ _id: { $in: serverIds }, enabled: true })
			.select("_id")
			.lean(),
		partyOf(player.userId, now),
	]);
	if (listed.length === 0) {
		throw new HttpError(
			409,
			"QUEUE_NO_SERVER",
			"These servers are not listed any more. Pick another playlist."
		);
	}
	const place = {
		...WAITING,
		joinedAt: now,
		partyId: party?.id ?? null,
		partyLeader: party?.leader ?? null,
		seenAt: now,
		serverIds: listed.map((server) => server._id),
		steamId: player.steamId,
		title,
	};
	await ServerQueueModel.updateOne(
		{ userId: player.userId },
		{ $set: place },
		{ upsert: true }
	);
	return await checkQueue(player, now);
}

/** Leaves the queue, or gives a kept place back ("Not now"). */
export async function leaveQueue({ userId }: QueuePlayer): Promise<void> {
	const row = await ServerQueueModel.findOneAndDelete({ userId }).lean();
	if (row) {
		logEvent("info", {
			action: "servers.queue.leave",
			matchId: row.matchId ?? null,
		});
	}
}
