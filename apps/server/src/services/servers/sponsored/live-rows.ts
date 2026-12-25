// When a sponsored server's row counts (titantf/titan#672): an order row lasts
// while its order is active, an adopted row until its paid time is over. The
// same rule as `findServerSponsor` in ./lookup.ts, for many rows in one read.
import { SponsoredServerModel, StartupOrderModel } from "@hype/db";
import type { Types } from "mongoose";

interface SponsorRow {
	orderId?: Types.ObjectId | null;
	paidUntil?: Date | null;
	source: string;
}

/** Those of these `active` rows whose sponsor is live now. */
export async function liveSponsorRows<T extends SponsorRow>(
	rows: readonly T[],
	now: number
): Promise<T[]> {
	const orderIds = rows
		.filter((row) => row.source === "order" && row.orderId)
		.map((row) => row.orderId);
	const activeOrders = new Set(
		orderIds.length === 0
			? []
			: (
					await StartupOrderModel.find({
						_id: { $in: orderIds },
						status: "active",
					})
						.select({ _id: 1 })
						.lean()
				).map((order) => String(order._id))
	);
	return rows.filter((row) =>
		row.source === "order"
			? Boolean(row.orderId && activeOrders.has(String(row.orderId)))
			: !row.paidUntil || row.paidUntil.getTime() > now
	);
}

/** The live owner of each sponsored server, or of this one; both by id. */
export async function liveOwners(
	serverId: Types.ObjectId | string | null = null,
	now = Date.now()
): Promise<Map<string, string>> {
	const found = await SponsoredServerModel.find({
		active: true,
		...(serverId ? { gameServerId: serverId } : {}),
	})
		.select({
			gameServerId: 1,
			orderId: 1,
			paidUntil: 1,
			source: 1,
			userId: 1,
		})
		.lean();
	const rows = await liveSponsorRows(found, now);
	return new Map(
		rows.map((row) => [String(row.gameServerId), String(row.userId)])
	);
}
