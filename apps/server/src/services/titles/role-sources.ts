// Who holds the sponsor role now, for the role titles (#945,
// ./role-sync.ts). Read-only.
//
// - Sponsor (#672): the owner of a sponsored server whose sponsorship is live,
//   as services/servers/sponsored/lookup.ts decides: an order row while its
//   Startup order is active, an adopted row until its paid time is over.
// - registryAddresses: the event server addresses of titan's game servers.
// Event host is no title any more (#836): see
// services/game/server-admin/event-hosts.ts.
import {
	GameServerModel,
	type mongoose,
	SponsoredServerModel,
	StartupOrderModel,
} from "@hype/db";

import { hostOf } from "../servers/sponsored/lookup";

type ObjectId = mongoose.Types.ObjectId;

/**
 * The addresses an event's server field may hold to be on a registry
 * server: every "host:port", and each bare host that only one server has.
 */
export async function registryAddresses(): Promise<string[]> {
	const servers = await GameServerModel.find({}, { address: 1 }).lean<
		{ address: string }[]
	>();
	const hosts = new Map<string, number>();
	for (const { address } of servers) {
		const host = hostOf(address);
		hosts.set(host, (hosts.get(host) ?? 0) + 1);
	}
	const unique = [...hosts].flatMap(([host, n]) => (n === 1 ? [host] : []));
	return [...new Set([...servers.map((s) => s.address), ...unique])];
}

interface SponsorRow {
	orderId?: ObjectId | null;
	paidUntil?: Date | null;
	source: string;
	userId: ObjectId;
}

/** Owners of a sponsored server whose sponsorship is live. */
export async function sponsorIds(
	now: Date,
	only?: ObjectId[]
): Promise<ObjectId[]> {
	const rows = await SponsoredServerModel.find(
		{ active: true, ...(only ? { userId: { $in: only } } : {}) },
		{ orderId: 1, paidUntil: 1, source: 1, userId: 1 }
	).lean<SponsorRow[]>();
	const orderIds = rows.flatMap((row) =>
		row.source === "order" && row.orderId ? [row.orderId] : []
	);
	const active = orderIds.length
		? await StartupOrderModel.find(
				{ _id: { $in: orderIds }, status: "active" },
				{ _id: 1 }
			).lean<{ _id: ObjectId }[]>()
		: [];
	const liveOrders = new Set(active.map((order) => String(order._id)));
	const live = rows.filter((row) =>
		row.source === "order"
			? Boolean(row.orderId && liveOrders.has(String(row.orderId)))
			: !row.paidUntil || row.paidUntil.getTime() > now.getTime()
	);
	return [
		...new Map(live.map((row) => [String(row.userId), row.userId])).values(),
	];
}
