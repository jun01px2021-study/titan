// Gems that staff credited by hand for a metal trade (../commerce/metal-orders).
// The site cannot see whether Steam took such a trade back: only a person who
// can open the account does. So the bot sends no withdrawal those gems may have
// paid until somebody looked the trade up, once Steam can no longer take it
// back, and wrote down what it showed. One look per metal order is enough.
import type { BotMetalTrade } from "@hype/contracts/bot-exchange";
import { BOT_GEMS_HOLD_DAYS } from "@hype/contracts/withdrawal-limits";
import { ExchangeOrderModel, LedgerEntryModel } from "@hype/db";

import type { StaffActor } from "../admin/logs";
import { STAFF_CONFIRMED } from "../commerce/bought-gems";
import { orderDate } from "../commerce/exchange";
import type { ClientSession, ObjectId } from "../commerce/types";
import { TradebotError } from "./errors";
import { conflict, type PayoutOrderLean } from "./payout-order";

const HOLD_MS = BOT_GEMS_HOLD_DAYS * 86_400_000;

type Withdrawal = Pick<PayoutOrderLean, "_id" | "date" | "userId">;

interface MetalGems {
	createdAt: Date;
	delta: number;
	meta?: { refined?: number };
	refId?: string;
	userId: ObjectId;
}

const toTrade = (row: MetalGems): BotMetalTrade => ({
	confirmedAt: row.createdAt.toISOString(),
	gems: row.delta,
	lookupFrom: new Date(row.createdAt.getTime() + HOLD_MS).toISOString(),
	orderId: row.refId ?? "",
	refined: row.meta?.refined ?? 0,
});

/**
 * The metal trades to look up for each of these withdrawals: confirmed before
 * the withdrawal was placed, since later gems cannot have paid it. The reads
 * run one after the other.
 */
export async function metalTradesToLookUp(
	withdrawals: Withdrawal[],
	session?: ClientSession
): Promise<(withdrawal: Withdrawal) => BotMetalTrade[]> {
	const opts = session ? { session } : {};
	const rows = await LedgerEntryModel.find(
		{
			currency: "gems",
			delta: { $gt: 0 },
			reason: STAFF_CONFIRMED,
			userId: { $in: withdrawals.map((w) => w.userId) },
		},
		"createdAt delta meta refId userId",
		opts
	)
		.sort({ createdAt: 1 })
		.lean<MetalGems[]>();
	const lookedUp = await ExchangeOrderModel.find(
		{
			_id: { $in: rows.flatMap((r) => (r.refId ? [r.refId] : [])) },
			"tradeLookup.at": { $exists: true },
		},
		"_id",
		opts
	).lean<{ _id: ObjectId }[]>();
	const done = new Set(lookedUp.map((o) => String(o._id)));
	const open = rows.filter((r) => !done.has(r.refId ?? ""));
	return (withdrawal) =>
		open
			.filter(
				(r) =>
					String(r.userId) === String(withdrawal.userId) &&
					r.createdAt <= orderDate(withdrawal)
			)
			.map(toTrade);
}

/** Steam can still take one of these trades back: too early for a look. */
export const isLookupTooEarly = (trades: BotMetalTrade[], now: Date): boolean =>
	trades.some((t) => new Date(t.lookupFrom) > now);

const orderIds = (trades: BotMetalTrade[]): string =>
	trades.map((t) => t.orderId).join(", ");

/**
 * At approval: 409 while a metal trade waits for its look on Steam. With the
 * note it is written on the metal orders. Returns the staff log's words for it.
 */
export async function recordLookup(
	withdrawal: Withdrawal,
	note: string | undefined,
	actor: StaffActor,
	now: Date,
	session: ClientSession
): Promise<string> {
	const tradesOf = await metalTradesToLookUp([withdrawal], session);
	const trades = tradesOf(withdrawal);
	if (trades.length === 0) {
		return "";
	}
	if (isLookupTooEarly(trades, now)) {
		throw conflict(
			"LOOKUP_TOO_EARLY",
			`Steam can still take back the metal this player paid with (order ${orderIds(trades)}). Look it up ${BOT_GEMS_HOLD_DAYS} days after staff confirmed it.`
		);
	}
	if (!note) {
		throw new TradebotError(
			409,
			"LOOKUP_REQUIRED",
			`This player has gems from a metal trade that staff confirmed by hand (order ${orderIds(trades)}). Look it up on Steam and write down what it showed.`,
			{ details: { metalTrades: trades } }
		);
	}
	await ExchangeOrderModel.updateMany(
		{ _id: { $in: trades.flatMap((t) => (t.orderId ? [t.orderId] : [])) } },
		{ $set: { tradeLookup: { at: now, byId: actor.id, note } } },
		{ session }
	);
	return `; metal order ${orderIds(trades)} looked up on Steam: ${note}`;
}
