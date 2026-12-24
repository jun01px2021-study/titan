// Hot values and a notice a website action has for the game server the
// player is on (a rebirth, #675). A website action runs without a game
// server, so the `hot` and `notice` of `runSiteAction` are dropped; this
// queues them instead, in the action's transaction. The next
// `POST /players:revs` answer of a server the player is present on carries
// them once (`hot`, `notices`). The rev the action moves wakes that held call,
// so they arrive within seconds and without a map change. A player who is on
// no server gets nothing queued: their next join snapshot has the new values.
//
// A held event that is applied later (budget-hold.ts) has no batch answer
// either: its notices take the same way, under the id of the event (#1945).
import { GamePlayerPushModel, GamePresenceModel, mongoose } from "@hype/db";
import type { FlatValues, Notice } from "@hype/game-contract";

import { flatValue, isHotPath } from "./hot-values";
import type { ClientSession, HotValue, ObjectId } from "./types";

/** How long a push waits for a revs answer before it is dropped. */
export const PLAYER_PUSH_TTL_MS = 2 * 60_000;

/** Most pushes one revs answer carries (the rest go in the next one). */
const MAX_PUSHES_PER_ANSWER = 50;

export interface PlayerPush {
	/** The game event that raised the notice (default: an id of its own). */
	eventId?: string;
	hot: readonly (readonly [string, HotValue])[];
	notice: { data: unknown; kind: string };
	steamId: string;
	/** Default `PLAYER_PUSH_TTL_MS`. */
	ttlMs?: number;
}

interface StoredPush {
	_id: ObjectId;
	eventId: string;
	hot?: { path: string; value: string }[];
	notice?: { data?: unknown; kind?: string };
	steamId: string;
}

/**
 * Queue `push` for the server the player is on, in `session`. False when the
 * player has no open session on any server (nothing is queued then).
 */
export async function queuePlayerPush(
	push: PlayerPush,
	session: ClientSession | null,
	now = new Date()
): Promise<boolean> {
	for (const [path] of push.hot) {
		if (!isHotPath(path)) {
			throw new Error(`queuePlayerPush: ${path} is not a registered hot path`);
		}
	}
	const online = await GamePresenceModel.exists({
		endedAt: null,
		steamId: push.steamId,
	}).session(session);
	if (!online) {
		return false;
	}
	const _id = new mongoose.Types.ObjectId();
	await GamePlayerPushModel.create(
		[
			{
				_id,
				createdAt: now,
				eventId: push.eventId ?? `site:${String(_id)}`,
				expiresAt: new Date(now.getTime() + (push.ttlMs ?? PLAYER_PUSH_TTL_MS)),
				hot: push.hot.map(([path, value]) => ({
					path,
					value: flatValue(value),
				})),
				notice: push.notice,
				steamId: push.steamId,
			},
		],
		session ? { session } : {}
	);
	return true;
}

export interface ClaimedPushes {
	/** steamId → dot path → value, in the order the pushes were queued. */
	hot: Record<string, FlatValues>;
	ids: ObjectId[];
	notices: Notice[];
}

function merge(docs: readonly StoredPush[]): ClaimedPushes {
	const out: ClaimedPushes = { hot: {}, ids: [], notices: [] };
	for (const doc of docs) {
		out.ids.push(doc._id);
		const values = out.hot[doc.steamId] ?? {};
		for (const { path, value } of doc.hot ?? []) {
			values[path] = value;
		}
		if (Object.keys(values).length > 0) {
			out.hot[doc.steamId] = values;
		}
		if (doc.notice?.kind) {
			out.notices.push({
				data: doc.notice.data ?? {},
				eventId: doc.eventId,
				kind: doc.notice.kind,
				steamId: doc.steamId,
			});
		}
	}
	return out;
}

/**
 * Claim the waiting pushes of `steamIds` (players present on `serverId`) for
 * one revs answer, oldest first. Each push is claimed by one answer only.
 */
export async function claimPlayerPushes(
	serverId: ObjectId,
	steamIds: readonly string[],
	now = new Date()
): Promise<ClaimedPushes> {
	if (steamIds.length === 0) {
		return merge([]);
	}
	const waiting = await GamePlayerPushModel.find(
		{
			claimedAt: null,
			expiresAt: { $gt: now },
			steamId: { $in: [...steamIds] },
		},
		{ eventId: 1, hot: 1, notice: 1, steamId: 1 }
	)
		.sort({ createdAt: 1, _id: 1 })
		.limit(MAX_PUSHES_PER_ANSWER)
		.lean<StoredPush[]>();
	const claimed = await Promise.all(
		waiting.map(async (doc) => {
			const res = await GamePlayerPushModel.updateOne(
				{ _id: doc._id, claimedAt: null },
				{ $set: { claimedAt: now, claimedBy: serverId } }
			);
			return res.modifiedCount === 1 ? doc : null;
		})
	);
	return merge(claimed.filter((doc): doc is StoredPush => doc !== null));
}

/** Give back pushes claimed for an answer nobody received. */
export async function releasePlayerPushes(
	serverId: ObjectId,
	ids: readonly ObjectId[]
): Promise<void> {
	if (ids.length === 0) {
		return;
	}
	await GamePlayerPushModel.updateMany(
		{ _id: { $in: [...ids] }, claimedBy: serverId },
		{ $set: { claimedAt: null, claimedBy: null } }
	);
}
