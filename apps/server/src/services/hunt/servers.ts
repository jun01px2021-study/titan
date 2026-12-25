// The servers The Hunt (#387) plays on: our own, where play counts, and that
// answer right now.
import { GameServerModel, ServerLiveModel } from "@hype/db";

import { playPaysNothing } from "../game/core/idle-server";
import { type Id, MINUTE_MS } from "./hunts";

/** The live state of a server must be this fresh. */
const LIVE_MS = 3 * MINUTE_MS;

const AFK_TAG_RE = /^afk$/iu;

export interface LiveRow {
	lastSeenAt?: Date | null;
	locked?: boolean;
	map?: string;
	online?: boolean;
	/** People only: bots are not in it. */
	players?: number;
	serverId: Id;
}

export const peopleOn = (row: LiveRow | null): number => row?.players ?? 0;

/** Our own servers that are up now, with or without players. */
export async function liveServers(now: Date): Promise<LiveRow[]> {
	const servers = await GameServerModel.find(
		{
			enabled: true,
			locked: { $ne: true },
			suspendedAt: null,
			trust: "official",
		},
		{ tags: 1 }
	).lean<{ _id: Id; tags?: string[] }[]>();
	const ids = servers
		.filter(({ tags = [] }) => {
			const afk = tags.some((tag) => AFK_TAG_RE.test(tag.trim()));
			return !(afk || playPaysNothing({ tags }));
		})
		.map((server) => server._id);
	return await ServerLiveModel.find(
		{
			lastSeenAt: { $gte: new Date(now.getTime() - LIVE_MS) },
			locked: { $ne: true },
			online: true,
			serverId: { $in: ids },
		},
		{ map: 1, players: 1, serverId: 1 }
	).lean<LiveRow[]>();
}
