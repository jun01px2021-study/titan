// Exchange staff tools: delivery queue (orders.php / update_order.php /
// external/admin/_order_update.php) and stock. Grants: ./exchange-grants.
import type { ExchangeOrderItem } from "@hype/contracts/item-withdrawals";
import type {
	MetalLookup,
	SeenRequirements,
} from "@hype/contracts/withdrawal-requirements";
import {
	ExchangeOrderModel,
	type ExchangeOrderStatus,
	type ExchangeOrderType,
	ProfileModel,
	StockModel,
	type StockType,
} from "@hype/db";
import { isoOrNull } from "@hype/db/lib/created-at";
import { withTransaction } from "@hype/db/lib/tx";
import { logStaffAction, type StaffActor } from "../admin/logs";
import {
	isLookupTooEarly,
	metalTradesBehind,
	recordLookup,
	uniqueTrades,
} from "../tradebot/metal-lookups";
import { assertNotOwn } from "../tradebot/payout-order";
import {
	assertSteamChecked,
	needsSteamCheck,
	payoutOfferIds,
	steamCheckNote,
	steamChecksOf,
} from "../tradebot/payout-review";
import { CommerceError } from "./errors";
import { type ExchangeOrderLean, getStock, serializeOrder } from "./exchange";
import { isItemOrder, serializeOrderItems } from "./item-order";
import {
	type AdminOrderAction,
	refundGemsOf,
	settleUser,
} from "./order-settle";
import { sortBy } from "./sort";
import type { SteamBanState } from "./steam-bans";
import type { ClientSession, ObjectId } from "./types";
import { type CommerceProfile, getProfileByUserId } from "./users";
import {
	askSteamBans,
	assertUnmetSeen,
	isWithdrawal,
	type UnmetWithdrawal,
	unmetByPlayer,
	unmetNote,
	unmetWithdrawals,
} from "./withdrawal-delivery";

type Id = string | ObjectId;

export async function setStock(
	type: StockType,
	patch: { priceCents?: number; quantity?: number },
	actor?: StaffActor
) {
	await withTransaction(async (session) => {
		const before = await StockModel.findOneAndUpdate(
			{ type },
			{ $set: patch, $setOnInsert: { type } },
			{ session, upsert: true }
		).lean<{ priceCents?: number; quantity?: number } | null>();
		if (actor) {
			const changes = (["priceCents", "quantity"] as const)
				.filter((k) => patch[k] !== undefined)
				.map((k) => `${k} ${before?.[k] ?? "unset"} → ${patch[k]}`);
			await logStaffAction(
				actor,
				`set ${type} stock: ${changes.join(", ") || "no change"}`,
				{ session }
			);
		}
	});
	return getStock();
}

/* --------------------------------- admin ---------------------------------- */

export const QUEUE_TYPES: ExchangeOrderType[] = [
	"Withdraw Gems",
	"Buy Keys",
	"Buy Refined",
];

/** A withdrawal the trade bot is busy with is not the staff queue's to touch. */
const NOT_WITH_BOT = {
	"payout.state": { $nin: ["approved", "sending", "sent"] },
} as const;

/** The picked TF2 items a player waits for, and what those are worth in scrap. */
interface QueuedItems {
	items: ExchangeOrderItem[];
	scrap: number;
}

function itemsByPlayer(
	orders: readonly ExchangeOrderLean[]
): Map<string, QueuedItems> {
	const byPlayer = new Map<string, QueuedItems>();
	for (const order of orders.filter(isItemOrder)) {
		const id = String(order.userId);
		const known = byPlayer.get(id);
		byPlayer.set(id, {
			items: [...(known?.items ?? []), ...serializeOrderItems(order)],
			scrap: (known?.scrap ?? 0) + order.amount,
		});
	}
	return byPlayer;
}

/**
 * orders.php default view: pending/failed delivery orders grouped per user
 * (SUM(amount)), pending first then largest amount.
 */
export async function adminQueue() {
	const rows = await ExchangeOrderModel.aggregate<{
		_id: { type: ExchangeOrderType; userId: ObjectId };
		amount: number;
		count: number;
		date: Date;
		status: ExchangeOrderStatus;
	}>([
		{
			$match: {
				...NOT_WITH_BOT,
				status: { $in: ["pending", "failed"] },
				type: { $in: QUEUE_TYPES },
			},
		},
		{
			$group: {
				_id: { type: "$type", userId: "$userId" },
				amount: { $sum: "$amount" },
				count: { $sum: 1 },
				date: { $min: "$date" },
				// "failed" > "pending" alphabetically → $min gives pending when any is pending.
				status: { $min: "$status" },
			},
		},
		{ $sort: sortBy(["amount", -1], ["status", -1]) },
		{ $limit: 500 },
	]);
	const profiles = await ProfileModel.find(
		{ userId: { $in: rows.map((r) => r._id.userId) } },
		"userId steamId name avatar tradeUrl gems"
	).lean<CommerceProfile[]>();
	const byUser = new Map(profiles.map((p) => [String(p.userId), p]));
	const withdrawing = rows.filter((r) => r._id.type === "Withdraw Gems");
	const withdrawals: Record<string, unknown> = {
		...NOT_WITH_BOT,
		status: { $in: ["pending", "failed"] },
		type: "Withdraw Gems",
		userId: { $in: withdrawing.map((r) => r._id.userId) },
	};
	const open =
		await ExchangeOrderModel.find(withdrawals).lean<ExchangeOrderLean[]>();
	const checks = await unmetByPlayer(open, new Date());
	const queued = itemsByPlayer(open);
	return rows
		.map((r) => {
			const p = byUser.get(String(r._id.userId));
			const isWithdrawalRow = r._id.type === "Withdraw Gems";
			const picked = isWithdrawalRow
				? queued.get(String(r._id.userId))
				: undefined;
			return {
				/** Metal or keys only: picked items are in `items`. */
				amount: Math.max(0, r.amount - (picked?.scrap ?? 0)),
				count: r.count,
				date: r.date.toISOString(),
				/** The picked TF2 items this player waits for. */
				items: picked?.items ?? [],
				status: r.status,
				/** When Steam last answered about bans of the account (withdrawals). */
				steamCheckedAt: isWithdrawalRow
					? isoOrNull(checks.steamCheckedAt.get(p?.steamId ?? ""))
					: null,
				type: r._id.type,
				/** Withdrawal requirements this player does not meet now. */
				unmet: isWithdrawalRow
					? (checks.unmet.get(String(r._id.userId)) ?? [])
					: [],
				user: {
					avatar: p?.avatar ?? "",
					gems: p?.gems ?? 0,
					id: String(r._id.userId),
					name: p?.name ?? "Unknown",
					steamId: p?.steamId ?? "",
					tradeUrl: p?.tradeUrl ?? "",
				},
			};
		})
		.sort((a, b) => {
			// The rows come largest first, and the sort keeps that.
			if (a.status === b.status) {
				return 0;
			}
			return a.status === "pending" ? -1 : 1;
		});
}

/** orders.php per-user view: all delivery orders of one user + their gems balance. */
export async function adminUserOrders(userId: Id) {
	const profile = await getProfileByUserId(userId);
	const orders = await ExchangeOrderModel.find({ userId })
		.sort(sortBy(["date", -1], ["_id", -1]))
		.limit(500)
		.lean<ExchangeOrderLean[]>();
	return {
		orders: orders.map((o) => ({
			...serializeOrder(o),
			/** What the trade bot did for a withdrawal it was given. */
			payout: o.payout
				? {
						offerIds: payoutOfferIds(o.payout),
						reason: o.payout.reason ?? null,
						state: o.payout.state,
					}
				: null,
		})),
		user: {
			avatar: profile.avatar ?? "",
			gems: profile.gems ?? 0,
			id: String(profile.userId),
			name: profile.name ?? "",
			steamId: profile.steamId,
			tradeUrl: profile.tradeUrl ?? "",
		},
	};
}

const ACTION_FROM: Record<AdminOrderAction, ExchangeOrderStatus[]> = {
	deliver: ["pending", "failed"],
	fail: ["pending"],
	refund: ["pending", "failed"],
};
const ACTION_TO: Record<AdminOrderAction, ExchangeOrderStatus> = {
	deliver: "delivered",
	fail: "failed",
	refund: "refunded",
};

/**
 * update_order.php / _order_update.php — applies to all of a user's queued
 * delivery orders (legacy behaviour) or to a single order.
 * deliver: → delivered, "Order Delivered" notification. For withdrawals never
 * the staff member's own, and with the look on Steam that a metal trade needs
 * (../tradebot/metal-lookups): one that is too early refuses the whole call.
 * fail: pending → failed, "Order Failed" notification (no refund).
 * refund: → refunded, gems returned (1,000 gems per refined) + stock released.
 */
export interface OrderTarget extends MetalLookup {
	/** Staff saw on Steam that no offer of the bot is open or accepted. */
	checkedOnSteam?: boolean;
	orderId?: string;
	/** The unmet requirements staff saw, by order, and deliver in spite of. */
	seenRequirements?: SeenRequirements;
	/** Only this queue type (the queue row's type); omit for every type. */
	type?: ExchangeOrderType;
	userId?: string;
}

/** Steam's bans of the players whose withdrawals would be delivered. */
async function steamBansFor(action: AdminOrderAction, target: OrderTarget) {
	if (action !== "deliver") {
		return new Map<string, SteamBanState>();
	}
	const orders = await ExchangeOrderModel.find(orderFilter(action, target))
		.select("type userId")
		.lean<ExchangeOrderLean[]>();
	return await askSteamBans(orders.filter(isWithdrawal).map((o) => o.userId));
}

export async function processOrders(
	action: AdminOrderAction,
	target: OrderTarget,
	actor: StaffActor
) {
	// May ask Steam, so before the transaction.
	const steam = await steamBansFor(action, target);
	return await withTransaction(async (session) => {
		const { done, lookedUp, unmet } = await transitionOrders(
			action,
			target,
			actor,
			steam,
			session
		);
		const byUser = new Map<string, ExchangeOrderLean[]>();
		for (const o of done) {
			const list = byUser.get(String(o.userId)) ?? [];
			list.push(o);
			byUser.set(String(o.userId), list);
		}
		for (const [uid, orders] of byUser) {
			// biome-ignore lint/performance/noAwaitInLoops: writes share one transaction session (no parallel ops on a session)
			await settleUser(action, uid, orders, session);
		}
		const refundedGems =
			action === "refund" ? done.reduce((n, o) => n + refundGemsOf(o), 0) : 0;
		await logStaffAction(
			actor,
			`${ACTION_TO[action]} ${done.length} exchange order(s) of ${[...byUser.keys()].map((u) => `"${u}"`).join(", ")}: ${done.map((o) => `${String(o._id)} (${o.type}, ${o.amount})`).join(", ")}${action === "refund" ? `; refunded ${refundedGems} gems` : ""}${steamCheckNote(steamChecksOf(done))}${unmetNote(unmet)}${lookedUp}`,
			{ session }
		);
		return {
			orderIds: done.map((o) => String(o._id)),
			refundedGems,
			updated: done.length,
		};
	});
}

/**
 * Count and gem refund of what an action would touch, the withdrawals to look
 * up on Steam first, the requirements their players do not meet and the metal
 * trades that staff confirmed by hand (confirm dialog).
 */
export async function previewOrders(
	action: AdminOrderAction,
	target: OrderTarget
) {
	const orders = await ExchangeOrderModel.find(orderFilter(action, target))
		.limit(500)
		.lean<ExchangeOrderLean[]>();
	const withdrawals = action === "deliver" ? orders.filter(isWithdrawal) : [];
	const now = new Date();
	const metalTrades = uniqueTrades(
		withdrawals,
		await metalTradesBehind(withdrawals)
	);
	return {
		count: orders.length,
		/** Steam can still take one of `metalTrades` back: not to be delivered. */
		lookupTooEarly: isLookupTooEarly(metalTrades, now),
		metalTrades,
		refundGems:
			action === "refund" ? orders.reduce((n, o) => n + refundGemsOf(o), 0) : 0,
		steamCheck: steamChecksOf(orders),
		types: [...new Set(orders.map((o) => o.type))],
		unmet:
			action === "deliver"
				? await unmetWithdrawals(
						orders,
						await steamBansFor(action, target),
						now
					)
				: [],
	};
}

function orderFilter(
	action: AdminOrderAction,
	target: OrderTarget
): Record<string, unknown> {
	const filter: Record<string, unknown> = {
		...NOT_WITH_BOT,
		status: { $in: ACTION_FROM[action] },
		type: { $in: QUEUE_TYPES },
	};
	if (target.orderId) {
		filter._id = target.orderId;
	} else if (target.userId) {
		filter.userId = target.userId;
		if (target.type) {
			filter.type = target.type;
		}
	} else {
		throw new CommerceError(400, "BAD_REQUEST", "orderId or userId required");
	}
	return filter;
}

/** Conditionally move each matching order to the action's target status. */
async function transitionOrders(
	action: AdminOrderAction,
	target: OrderTarget,
	actor: StaffActor,
	steam: ReadonlyMap<string, SteamBanState>,
	session: ClientSession
): Promise<{
	done: ExchangeOrderLean[];
	/** The staff log's words for the metal trades that were looked up. */
	lookedUp: string;
	unmet: UnmetWithdrawal[];
}> {
	const filter = orderFilter(action, target);
	const candidates = await ExchangeOrderModel.find(filter, null, {
		session,
	}).lean<ExchangeOrderLean[]>();
	const withdrawals =
		action === "deliver" ? candidates.filter(isWithdrawal) : [];
	const now = new Date();
	assertNotOwn(withdrawals, actor.id);
	assertSteamChecked(steamChecksOf(candidates), target.checkedOnSteam);
	const unmet = await unmetWithdrawals(withdrawals, steam, now, session);
	assertUnmetSeen(unmet, target.seenRequirements);
	const lookedUp = await recordLookup(withdrawals, target, actor, now, session);
	const done: ExchangeOrderLean[] = [];
	for (const o of candidates) {
		// biome-ignore lint/performance/noAwaitInLoops: conditional per-order transition inside one transaction
		const updated = await ExchangeOrderModel.findOneAndUpdate(
			{ _id: o._id, ...NOT_WITH_BOT, status: { $in: ACTION_FROM[action] } },
			{
				$set: {
					handledAt: new Date(),
					handledById: actor.id,
					status: ACTION_TO[action],
					// Staff close a withdrawal the bot gave up on.
					...(o.payout && action !== "fail"
						? { "payout.state": action === "deliver" ? "done" : "returned" }
						: {}),
					...(needsSteamCheck(o.payout)
						? {
								"payout.steamCheckedAt": new Date(),
								"payout.steamCheckedById": actor.id,
							}
						: {}),
				},
			},
			{ session }
		).lean<ExchangeOrderLean>();
		if (updated) {
			done.push(updated);
		}
	}
	if (!done.length) {
		throw new CommerceError(404, "NO_ORDERS", "No matching orders to update");
	}
	const moved = new Set(done.map((o) => String(o._id)));
	return {
		done,
		lookedUp,
		unmet: unmet.filter((u) => moved.has(u.id)),
	};
}
