// Implements the chat package's server adapter (services/chat/servers.ts)
// with the live server state, connect/disconnect logs and the registry.
import {
	GamePresenceModel,
	GameServerModel,
	ServerConnectModel,
	ServerDisconnectModel,
	ServerLiveModel,
} from "@hype/db";
import { LIMITS } from "@hype/game-contract";
import { serverPlaceCode } from "@hype/game-contract/server-places";

import {
	type ChatPresenceEvent,
	type ChatServerDirectory,
	registerChatServerDirectory,
} from "../chat/servers";
import { serverRegion } from "./format";
import { getLivePings, shownCountryId } from "./live";
import { ownSteamIds } from "./live-state/read";
import { loadLive } from "./live-state/store";

/**
 * Open game sessions heard from recently (the presence sweep closes the
 * silent ones after the same time). A session whose end never arrived (a
 * crash, a lost event) stays open that long, so sessions only speak for a
 * server whose own player list is not known (`playersIn`).
 */
const liveSessionFilter = (now: Date) => ({
	endedAt: null,
	lastSeenAt: {
		$gte: new Date(now.getTime() - LIMITS.presenceSweepSeconds * 1000),
	},
});

/** The fields of a connect / disconnect row the chat shows. */
interface PresenceRow {
	_id: unknown;
	createdAt?: Date;
	hostname?: string;
	ip?: string;
	server?: string;
	steamId?: string;
}

const joinEvent = (row: PresenceRow): ChatPresenceEvent => ({
	at: row.createdAt ?? new Date(),
	id: `c:${String(row._id)}`,
	kind: "join",
	serverIp: row.ip ?? "",
	serverName: row.server ?? "",
	steamId: String(row.steamId),
});

const leaveEvent = (row: PresenceRow): ChatPresenceEvent => ({
	at: row.createdAt ?? new Date(),
	id: `d:${String(row._id)}`,
	kind: "leave",
	serverIp: row.ip ?? "",
	serverName: row.hostname || row.server || "",
	steamId: String(row.steamId),
});

/** A change-stream document as an event (null without a player). */
const fromInsert =
	(toEvent: (row: PresenceRow) => ChatPresenceEvent) =>
	(doc: Record<string, unknown>): ChatPresenceEvent | null =>
		doc.steamId ? toEvent(doc as unknown as PresenceRow) : null;

export const chatServerDirectoryImpl: ChatServerDirectory = {
	async listServers() {
		const nodes = await GameServerModel.find({ enabled: true })
			.select("address countryId flagId region")
			.lean();
		const pings = await getLivePings(
			Date.now(),
			nodes.map((n) => n._id)
		);
		const byServer = new Map(pings.map((p) => [String(p.serverId), p]));
		return nodes.map((n) => {
			const p = byServer.get(String(n._id));
			return {
				connecting: p?.connecting ?? 0,
				countryId: shownCountryId(n),
				flagId: n.flagId,
				hostname: p?.hostname ?? "",
				ip: n.address,
				map: p?.map ?? "",
				online: Boolean(p),
				players: p?.players ?? 0,
				regionId: serverRegion(n),
				slots: p?.slots ?? 0,
			};
		});
	},
	async playersIn(ip) {
		const nodes = await GameServerModel.find(ip ? { address: ip } : {})
			.select("_id")
			.lean();
		if (nodes.length === 0) {
			return [];
		}
		const serverIds = nodes.map((n) => n._id);
		const now = new Date();
		// A server's own list is who is on it now: an open session never adds
		// anyone to it (#1456). A server whose list is missing or late still
		// shows who plays on it, by its open sessions.
		const docs = await loadLive(serverIds);
		const present = new Set<string>();
		const unsure: typeof serverIds = [];
		for (const serverId of serverIds) {
			const doc = docs.get(String(serverId));
			const own = doc ? ownSteamIds(doc, now) : null;
			for (const steamId of own?.steamIds ?? []) {
				present.add(steamId);
			}
			if (!own?.complete) {
				unsure.push(serverId);
			}
		}
		if (unsure.length > 0) {
			const sessions = await GamePresenceModel.distinct("steamId", {
				...liveSessionFilter(now),
				serverId: { $in: unsure },
			});
			for (const steamId of sessions) {
				present.add(String(steamId));
			}
		}
		return [...present];
	},
	async presenceEvents(ip, { after, limit }) {
		const filter = {
			createdAt: { $gt: after },
			...(ip ? { ip } : {}),
		};
		const [joins, leaves] = await Promise.all([
			ServerConnectModel.find(filter)
				.sort({ createdAt: 1 })
				.limit(limit)
				.lean(),
			ServerDisconnectModel.find(filter)
				.sort({ createdAt: 1 })
				.limit(limit)
				.lean(),
		]);
		const events: ChatPresenceEvent[] = [
			...joins.map(joinEvent),
			...leaves.map(leaveEvent),
		];
		return events
			.sort((a, b) => a.at.getTime() - b.at.getTime())
			.slice(0, limit);
	},
	async serverNames() {
		const nodes = await GameServerModel.find({})
			.select("address alias countryId region")
			.lean();
		const live = await ServerLiveModel.find({
			serverId: { $in: nodes.map((n) => n._id) },
		})
			.select("serverId hostname")
			.lean();
		const hostOf = new Map(
			live.map((l) => [String(l.serverId), l.hostname ?? ""])
		);
		return nodes.map((n) => ({
			alias: n.alias ?? "",
			hostname: hostOf.get(String(n._id)) ?? "",
			ip: n.address,
			place: serverPlaceCode({
				countryId: n.countryId,
				region: serverRegion(n),
			}),
		}));
	},
	presenceSources: () => [
		{
			collection: ServerConnectModel.collection.collectionName,
			toEvent: fromInsert(joinEvent),
		},
		{
			collection: ServerDisconnectModel.collection.collectionName,
			toEvent: fromInsert(leaveEvent),
		},
	],
};

/** Called once when the servers routes are loaded. */
export function registerServersChatDirectory(): void {
	registerChatServerDirectory(chatServerDirectoryImpl);
}
