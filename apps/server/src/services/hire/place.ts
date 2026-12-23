// Who is on the Idle server right now (#1758). Only an official server with
// the idle tag counts: jobs exist nowhere else.
import { GamePresenceModel, GameServerModel, type mongoose } from "@hype/db";

import { playPaysNothing } from "../game/core/idle-server";

type Id = mongoose.Types.ObjectId;

/** The idle servers jobs may run on. */
export async function idleServerIds(): Promise<Id[]> {
	const rows = await GameServerModel.find(
		{ enabled: true, trust: "official" },
		{ tags: 1 }
	).lean<{ _id: Id; tags?: string[] }[]>();
	return rows
		.filter((s) => playPaysNothing({ tags: s.tags ?? [] }))
		.map((s) => s._id);
}

/** SteamID64 -> the idle server that player is on now. */
export async function playersOnIdle(
	steamIds?: readonly string[]
): Promise<Map<string, Id>> {
	const serverIds = await idleServerIds();
	if (serverIds.length === 0 || steamIds?.length === 0) {
		return new Map();
	}
	const rows = await GamePresenceModel.find(
		{
			endedAt: null,
			serverId: { $in: serverIds },
			...(steamIds ? { steamId: { $in: [...steamIds] } } : {}),
		},
		{ serverId: 1, steamId: 1 }
	)
		.limit(1000)
		.lean<{ serverId: Id; steamId: string }[]>();
	return new Map(rows.map((r) => [r.steamId, r.serverId]));
}
