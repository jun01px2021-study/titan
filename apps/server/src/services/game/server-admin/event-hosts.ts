// The `eventhosts` server section (#836): who is Event host on this server and
// when. Event host is no title anyone owns or wears; it shows over the head of
// an approved event's host, only while the event runs and only on the server
// set for it in the event editor (`Event.serverIp`: the server's "host:port",
// or its bare host when no other registry server has that host).
//
// Lists the events on this server that run now or start within 15 minutes
// (running first), each with its host's SteamID64 and its start and end, so
// titan-hud switches the role on and off to the second between bootstrap
// refreshes. Removed, rejected or pending events, system events (no host) and
// legacy events without an end are left out; an all-day event runs 24 h.
import {
	EventModel,
	GameServerModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";
import { escapeRegex } from "@hype/db/lib/text";
import { EVENT_HOSTS_MAX, isIndividualSteamId64 } from "@hype/game-contract";

import { VISIBLE } from "../../events/access";
import { DAY_MS, effectiveEnd } from "../../events/schedule";
import { hostOf } from "../../servers/sponsored/lookup";
import type { GameServerCtx } from "../core/types";

type ObjectId = mongoose.Types.ObjectId;

/** An event that starts this soon is listed already. */
export const EVENT_HOSTS_LEAD_MS = 15 * 60_000;

interface HostedEvent {
	_id: ObjectId;
	endAt?: Date | null;
	hostId: ObjectId;
	hostSteamId?: string | null;
	startAt: Date;
}

export interface EventHostEntry {
	endAt: number;
	eventId: string;
	startAt: number;
	steamId: string;
}

const unix = (d: Date) => Math.floor(d.getTime() / 1000);

/** The `Event.serverIp` values that name this server. */
export async function eventAddressesOf(
	server: Pick<GameServerCtx, "address">
): Promise<string[]> {
	const host = hostOf(server.address);
	const sameHost = await GameServerModel.countDocuments({
		address: { $regex: `^${escapeRegex(host)}(:|$)` },
	});
	return sameHost <= 1 ? [server.address, host] : [server.address];
}

/** The hosts of the events on `server` that run now or start soon. */
export async function eventHostsOf(
	server: Pick<GameServerCtx, "address">,
	now = new Date()
): Promise<EventHostEntry[]> {
	const addresses = await eventAddressesOf(server);
	const events = await EventModel.find(
		{
			...VISIBLE,
			// An all-day event (endAt == startAt) runs 24 h from its start.
			$or: [
				{ endAt: { $gt: now } },
				{ startAt: { $gt: new Date(now.getTime() - DAY_MS) } },
			],
			hostId: { $type: "objectId" },
			serverIp: { $in: addresses },
			startAt: { $lte: new Date(now.getTime() + EVENT_HOSTS_LEAD_MS) },
		},
		{ endAt: 1, hostId: 1, hostSteamId: 1, startAt: 1 }
	)
		.sort({ startAt: 1, _id: 1 })
		.limit(50)
		.lean<HostedEvent[]>();
	const open = events
		// No end (legacy): over the moment it started.
		.filter((e) => Boolean(e.endAt))
		.filter((e) => effectiveEnd(e).getTime() > now.getTime())
		.slice(0, EVENT_HOSTS_MAX);
	const missing = open.filter(
		(e) => !isIndividualSteamId64(e.hostSteamId ?? "")
	);
	const profiles = missing.length
		? await ProfileModel.find(
				{ userId: { $in: missing.map((e) => e.hostId) } },
				{ steamId: 1, userId: 1 }
			).lean<{ steamId?: string | null; userId: ObjectId }[]>()
		: [];
	const steamOf = new Map(
		profiles.map((p) => [String(p.userId), p.steamId ?? ""])
	);
	return open.flatMap((e): EventHostEntry[] => {
		const steamId = isIndividualSteamId64(e.hostSteamId ?? "")
			? (e.hostSteamId as string)
			: (steamOf.get(String(e.hostId)) ?? "");
		if (!isIndividualSteamId64(steamId)) {
			return [];
		}
		return [
			{
				endAt: unix(effectiveEnd(e)),
				eventId: String(e._id),
				startAt: unix(e.startAt),
				steamId,
			},
		];
	});
}

export async function eventHostsSectionBody(server: GameServerCtx) {
	return { hosts: await eventHostsOf(server) };
}
