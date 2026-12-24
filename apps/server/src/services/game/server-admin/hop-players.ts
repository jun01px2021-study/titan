// server-admin: who plays on one listed server right now
// (`GET /servers/hop/:id/players`), for the "Join this server?" screen of the
// in-game server list. The names, levels and Away marks are the website's own
// (services/servers/live.ts `loadPlayers`, behind GET /api/servers), so a
// player the website does not list is not named in game either.
import { GameServerModel, mongoose } from "@hype/db";
import type { HopPlayersResponse } from "@hype/game-contract";

import { getLivePings, loadPlayers } from "../../servers/live";
import { LISTED_SERVERS } from "../../servers/servers-live";
import { cached } from "../../stats/cache";

/** How long one server's answer is reused in this process. */
const HOP_PLAYERS_TTL_MS = 5000;

export const HOP_PLAYERS_CACHE = "hop:players:";

async function readHopPlayers(id: string): Promise<HopPlayersResponse | null> {
	const _id = new mongoose.Types.ObjectId(id);
	const now = Date.now();
	const [listed, pings] = await Promise.all([
		GameServerModel.exists({ ...LISTED_SERVERS, _id }),
		getLivePings(now, [_id]),
	]);
	const [ping] = pings;
	if (!(listed && ping)) {
		return null;
	}
	const players = await loadPlayers([ping], now);
	return {
		bots: ping.bots,
		id,
		people: (players.get(String(ping._id)) ?? [])
			.map(({ away, level, name }) => ({ away: away ?? false, level, name }))
			.sort((a, b) => b.level - a.level || a.name.localeCompare(b.name)),
		players: ping.players,
	};
}

/** The people on a listed server that is up, highest level first; else null. */
export const hopPlayers = (id: string): Promise<HopPlayersResponse | null> => {
	const key = id.toLowerCase();
	return cached(HOP_PLAYERS_CACHE + key, HOP_PLAYERS_TTL_MS, () =>
		readHopPlayers(key)
	);
};
