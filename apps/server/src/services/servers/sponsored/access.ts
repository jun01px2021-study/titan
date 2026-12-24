// Who may run a sponsored server from the site (titantf/titan#672): its live
// owner, and the co-admins the owner picked. Read again on every request, so a
// sponsor that ended, a new owner or a removed co-admin counts at once. A
// server staff switched off in the registry has no panel. Everybody else, staff
// included, gets the answer of a server that does not exist.
import type { SponsoredRole } from "@hype/contracts/sponsored-server-panel";
import { GameServerModel, SponsoredServerModel } from "@hype/db";
import type { Types } from "mongoose";

import { notFound } from "../../../lib/errors";
import { STAFF_PLACE_FIELDS } from "../format";
import { liveSponsorRows } from "./live-rows";

/** The signed-in person, from their session. */
export interface SponsorCaller {
	id: string;
	steamId: string | null;
}

export interface SponsoredPlaceRow {
	_id: Types.ObjectId;
	address: string;
	alias?: string | null;
	countryId?: string | null;
	flagId?: string | null;
	region?: string | null;
}

export interface SponsoredAccess {
	coAdminSteamIds: string[];
	ownerId: Types.ObjectId;
	ownerSteamId: string;
	paidUntil: Date | null;
	role: SponsoredRole;
	server: SponsoredPlaceRow;
	/** When this owner's time began. */
	startedAt: Date;
}

/** The live sponsored servers of a person; `serverId` looks at that one only. */
export async function sponsoredServersOf(
	caller: SponsorCaller,
	serverId?: string,
	now = Date.now()
): Promise<SponsoredAccess[]> {
	const found = await SponsoredServerModel.find({
		active: true,
		...(serverId ? { gameServerId: serverId } : {}),
		$or: [
			{ userId: caller.id },
			...(caller.steamId ? [{ coAdminSteamIds: caller.steamId }] : []),
		],
	})
		.select({
			coAdminSteamIds: 1,
			gameServerId: 1,
			orderId: 1,
			paidUntil: 1,
			source: 1,
			startedAt: 1,
			steamId: 1,
			userId: 1,
		})
		.sort({ startedAt: 1, _id: 1 })
		.lean();
	const rows = await liveSponsorRows(found, now);
	if (rows.length === 0) {
		return [];
	}
	const servers = await GameServerModel.find({
		_id: { $in: rows.map((row) => row.gameServerId) },
		enabled: true,
	})
		.select(STAFF_PLACE_FIELDS)
		.lean<SponsoredPlaceRow[]>();
	const byId = new Map(servers.map((server) => [String(server._id), server]));
	return rows.flatMap((row) => {
		const server = byId.get(String(row.gameServerId));
		return server
			? [
					{
						coAdminSteamIds: row.coAdminSteamIds ?? [],
						ownerId: row.userId,
						ownerSteamId: row.steamId ?? "",
						paidUntil: row.paidUntil ?? null,
						role:
							String(row.userId) === caller.id
								? ("owner" as const)
								: ("co-admin" as const),
						server,
						startedAt: row.startedAt,
					},
				]
			: [];
	});
}

/** The caller's rights on one server, or 404. */
export async function sponsoredAccess(
	caller: SponsorCaller,
	serverId: string
): Promise<SponsoredAccess> {
	const [access] = await sponsoredServersOf(caller, serverId);
	if (!access) {
		throw notFound("Server not found");
	}
	return access;
}
