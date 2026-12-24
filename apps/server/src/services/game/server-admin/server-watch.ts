// Game server watch (#409, #410, #412), every minute from the live documents:
// a server that stopped sending heartbeats, one that restarted without a
// planned stop, one close to the engine's entity limit (it crashes with
// "ED_Alloc: no free edicts" there), and one with more players than the
// number staff set. docs/game/SERVER-STATUS.md "Alerts".
import {
	type GameAlertKind,
	GameAlertModel,
	GameServerModel,
	type mongoose,
	SERVER_LIVE_SNAPSHOT_SECONDS,
} from "@hype/db";

import { ENV } from "../../../env.server";
import { getServersConfig } from "../../servers/discord";
import { staffPlace } from "../../servers/format";
import { isLive } from "../../servers/live-state/state";
import { loadLive } from "../../servers/live-state/store";
import type { LiveState } from "../../servers/live-state/types";
import {
	applyServerChecks,
	type ServerAlertDeps,
	type ServerAlertSummary,
	type ServerCheck,
} from "./server-alerts";

type Id = mongoose.Types.ObjectId;

export const SERVER_WATCH_JOB = "game-server-watch";

const MINUTE_MS = 60_000;
const HEARTBEAT_MS = SERVER_LIVE_SNAPSHOT_SECONDS * 1000;
/** A heartbeat may be this late (map start, outbox batch). */
const GRACE_MS = MINUTE_MS;
/** A restart is news for this long; then its alert closes. */
const RESTART_OPEN_MS = 60 * MINUTE_MS;

const WATCH_KINDS: GameAlertKind[] = [
	"entitiesHigh",
	"playersHigh",
	"serverCrashed",
	"serverSilent",
];

export interface WatchSettings {
	/** Percent of the entity limit in use that alerts. */
	entityPercent: number;
	/** Heartbeats missed in a row that alert. */
	missedHeartbeats: number;
}

const settingsFromEnv = (): WatchSettings => ({
	entityPercent: ENV.SERVER_ALERT_ENTITY_PERCENT ?? 90,
	missedHeartbeats: ENV.SERVER_ALERT_MISSED_HEARTBEATS ?? 3,
});

interface WatchedServer {
	id: Id;
	name: string;
	/** Staff are told above this many players; 0 = never. */
	playerAlertAbove: number;
}

const clock = (at: Date) => `${at.toISOString().slice(11, 16)} UTC`;

function silentCheck(
	live: LiveState,
	{ missedHeartbeats }: WatchSettings,
	now: Date,
	upMs: number
): Omit<ServerCheck, "serverId" | "serverName"> | null {
	if (!live.plugin.snapshotAt) {
		return null;
	}
	const lastAt = new Date(live.plugin.snapshotAt);
	const quietMs = now.getTime() - lastAt.getTime();
	const active = quietMs > missedHeartbeats * HEARTBEAT_MS + GRACE_MS;
	if (active && upMs < HEARTBEAT_MS + GRACE_MS) {
		return null; // the API was away: the servers get one round to report
	}
	const state = isLive(live, now)
		? "The game server itself still answers, so its plugin or its link to the site is down."
		: "The game server does not answer either.";
	return {
		active,
		data: { lastHeartbeatAt: lastAt },
		kind: "serverSilent",
		message: `no heartbeat since ${clock(lastAt)} (${Math.floor(quietMs / MINUTE_MS)} min). ${state}`,
	};
}

function crashedCheck(
	live: LiveState,
	now: Date
): Omit<ServerCheck, "serverId" | "serverName"> {
	const { restart } = live.plugin;
	const unplanned =
		restart?.cause === "crashed" || restart?.cause === "vanished";
	if (!(restart && unplanned)) {
		return { active: false, kind: "serverCrashed", message: "" };
	}
	const seenAt = new Date(restart.seenAt);
	const startedAt = new Date(restart.startedAt);
	return {
		active: now.getTime() - seenAt.getTime() < RESTART_OPEN_MS,
		at: seenAt,
		data: { cause: restart.cause, startedAt },
		kind: "serverCrashed",
		message:
			restart.cause === "crashed"
				? `crashed and started again at ${clock(startedAt)}. The crash report is on the server in /srv/titan/crashes.`
				: `started again at ${clock(startedAt)} without having been stopped: the machine went down.`,
	};
}

function entityCheck(
	live: LiveState,
	{ entityPercent }: WatchSettings
): Omit<ServerCheck, "serverId" | "serverName"> | null {
	const { entities } = live.plugin;
	if (!entities) {
		return null; // older plugin
	}
	const { count, limit, peak } = entities;
	return {
		active: peak * 100 >= limit * entityPercent,
		data: { count, limit, map: live.map, peak },
		kind: "entitiesHigh",
		message: `used ${peak} of ${limit} entities (${Math.floor((peak * 100) / limit)}%) on ${live.map || "an unknown map"}, ${count} at the last heartbeat. The server crashes at the limit: change the map if it stays high.`,
	};
}

/**
 * More players than the set number (#409). Its alert closes, and the next one
 * may be posted, only below the number. At the number, while players are still
 * connecting (a map change) and while the server does not answer, the alert
 * stays as it is.
 */
function playersCheck(
	live: LiveState,
	above: number,
	now: Date
): Omit<ServerCheck, "serverId" | "serverName"> | null {
	const { connecting, map, players } = live;
	const active = above > 0 && players > above;
	if (above > 0) {
		const between = !active && players + connecting >= above;
		if (between || !isLive(live, now)) {
			return null;
		}
	}
	return {
		active,
		data: { above, map, players },
		kind: "playersHigh",
		message: `${players} players on ${map || "an unknown map"}, more than the ${above} set for this alert.`,
		rearms: true,
	};
}

/** Every check of one server, from its live document. Pure. */
export function checksOf(
	server: WatchedServer,
	live: LiveState,
	settings: WatchSettings,
	now: Date,
	/** How long this API process has run (ms). */
	upMs: number
): ServerCheck[] {
	return [
		silentCheck(live, settings, now, upMs),
		crashedCheck(live, now),
		entityCheck(live, settings),
		playersCheck(live, server.playerAlertAbove, now),
	].flatMap((check) =>
		check ? [{ ...check, serverId: server.id, serverName: server.name }] : []
	);
}

export interface WatchSummary extends ServerAlertSummary {
	/** The most entity slots any server used since its last heartbeat. */
	entities: { limit: number; peak: number; server: string } | null;
	/** Servers whose heartbeats are watched. */
	servers: number;
}

/** The job: check every game server that has ever reported. */
export async function watchServers({
	now = new Date(),
	settings = settingsFromEnv(),
	upMs = process.uptime() * 1000,
	...deps
}: ServerAlertDeps & {
	now?: Date;
	settings?: WatchSettings;
	upMs?: number;
} = {}): Promise<WatchSummary> {
	const rows = await GameServerModel.find(
		{
			apiKeyHash: { $gt: "" },
			enabled: true,
			suspendedAt: null,
			trust: { $ne: "dev" },
		},
		{ address: 1, alias: 1, playerAlertAbove: 1 }
	).lean<
		{
			_id: Id;
			address: string;
			alias?: string | null;
			playerAlertAbove?: number | null;
		}[]
	>();
	const config = await getServersConfig();
	const lives = await loadLive(rows.map((row) => row._id));
	let entities: WatchSummary["entities"] = null;
	let highest = -1;
	let servers = 0;
	const checks: ServerCheck[] = [];
	for (const row of rows) {
		const live = lives.get(String(row._id));
		if (!live) {
			continue;
		}
		if (live.plugin.snapshotAt) {
			servers += 1;
		}
		const { name } = staffPlace(row, live.hostname);
		const playerAlertAbove = row.playerAlertAbove ?? config.playerAlertAbove;
		const watched = { id: row._id, name, playerAlertAbove };
		checks.push(...checksOf(watched, live, settings, now, upMs));
		const used = live.plugin.entities;
		if (used && used.peak > highest) {
			highest = used.peak;
			entities = { limit: used.limit, peak: used.peak, server: name };
		}
	}
	// Disabled or suspended since: nothing watches it any more.
	const dropped = await GameAlertModel.updateMany(
		{
			kind: { $in: WATCH_KINDS },
			resolvedAt: null,
			serverId: { $nin: rows.map((row) => row._id) },
		},
		{ $set: { resolvedAt: now } }
	);
	const summary = await applyServerChecks(SERVER_WATCH_JOB, checks, now, deps);
	return {
		...summary,
		closed: summary.closed + dropped.modifiedCount,
		entities,
		servers,
	};
}
