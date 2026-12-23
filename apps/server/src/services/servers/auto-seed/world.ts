// Auto seed (#1691): every server as the rules see it, with the places other
// Auto seed players take.
import { AutoSeedModel, type mongoose } from "@hype/db";

import { buildHopList } from "../../game/server-admin/hop";
import { getServerViews, type ServerView } from "../live";
import { loadLive } from "../live-state/store";
import type { LiveState } from "../live-state/types";
import { SEEDER_FRESH_MS, type SeedServer } from "./rules";
import { usualPlayers } from "./usual";
import { activeOf, afkIsNoHelp } from "./xp";

type ObjectId = mongoose.Types.ObjectId;

const ROUND_RE = /^in (?:round|wave)$/i;

/** Accounts there or on the way: rows of `auto_seeds` that hold a place. */
export const holders = (now: Date) => ({
	kept: { reservedUntil: { $gt: now } },
	there: { askedAt: { $gt: new Date(now.getTime() - SEEDER_FRESH_MS) } },
});

interface Seat {
	kept: number;
	there: number;
}

/** Places taken by other Auto seed players, by server. */
async function seatsOf(
	userId: ObjectId,
	now: Date
): Promise<Map<string, Seat>> {
	const { kept, there } = holders(now);
	const rows = await AutoSeedModel.find({
		$or: [kept, there],
		userId: { $ne: userId },
	})
		.select({ currentServerId: 1, reservedUntil: 1, targetServerId: 1 })
		.lean();
	const seats = new Map<string, Seat>();
	for (const row of rows) {
		const onTheWay = (row.reservedUntil?.getTime() ?? 0) > now.getTime();
		// Someone on the way counts where they go, not where they were.
		const id = String(onTheWay ? row.targetServerId : row.currentServerId);
		const seat = seats.get(id) ?? { kept: 0, there: 0 };
		seat[onTheWay ? "kept" : "there"] += 1;
		seats.set(id, seat);
	}
	return seats;
}

export interface World {
	addresses: Map<string, string>;
	live: Map<string, LiveState>;
	servers: Map<string, SeedServer>;
}

function toSeedServer(
	view: ServerView,
	live: LiveState,
	name: string,
	seat: Seat | undefined,
	usual: number
): SeedServer | null {
	const { state } = view;
	if (!state) {
		return null;
	}
	return {
		active: activeOf(live),
		free:
			state.slots -
			state.players -
			state.connecting -
			(state.reserved ?? 0) -
			(seat?.kept ?? 0),
		id: view.serverId,
		idle: afkIsNoHelp(state.map, view.tags, view.alias, state.hostname),
		kept: seat?.kept ?? 0,
		locked: state.locked,
		name,
		region: view.region,
		roundRunning: ROUND_RE.test(state.status),
		seeders: (seat?.kept ?? 0) + (seat?.there ?? 0),
		slots: state.slots,
		usual,
	};
}

/** Every listed server that is online, as the rules see it. */
export async function loadWorld(userId: ObjectId, now: Date): Promise<World> {
	const [{ views }, live, seats, usual] = await Promise.all([
		getServerViews(now.getTime(), false),
		loadLive(),
		seatsOf(userId, now),
		usualPlayers(now),
	]);
	const rows = new Map(buildHopList(views, "").servers.map((s) => [s.id, s]));
	const world: World = { addresses: new Map(), live, servers: new Map() };
	for (const view of views) {
		const row = rows.get(view.serverId);
		const doc = live.get(view.serverId);
		const server =
			row && doc
				? toSeedServer(
						view,
						doc,
						row.name,
						seats.get(view.serverId),
						usual.get(view.address) ?? 0
					)
				: null;
		if (row && server) {
			world.servers.set(server.id, server);
			world.addresses.set(server.id, row.address);
		}
	}
	return world;
}
