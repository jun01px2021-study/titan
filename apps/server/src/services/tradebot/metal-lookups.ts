// Gems that staff credited by hand for a metal trade (../commerce/metal-orders).
// The site cannot see whether Steam took such a trade back: only a person who
// can open the account does. So no withdrawal those gems may have paid goes
// out, by the bot or by hand, until somebody looked the trade up, once Steam
// can no longer take it back, and wrote down what it showed. One look per metal
// order is enough.
import type { BotMetalTrade } from "@hype/contracts/bot-exchange";
import { BOT_GEMS_HOLD_DAYS } from "@hype/contracts/withdrawal-limits";
import type { MetalLookup } from "@hype/contracts/withdrawal-requirements";
import { ExchangeOrderModel, LedgerEntryModel } from "@hype/db";

import type { StaffActor } from "../admin/logs";
import { STAFF_CONFIRMED } from "../commerce/bought-gems";
import { orderDate } from "../commerce/exchange";
import type { ClientSession, ObjectId } from "../commerce/types";
import { TradebotError } from "./errors";
import type { PayoutOrderLean } from "./payout-order";

const HOLD_MS = BOT_GEMS_HOLD_DAYS * 86_400_000;

type Withdrawal = Pick<PayoutOrderLean, "_id" | "date" | "userId">;

interface MetalGems {
	createdAt: Date;
	delta: number;
	meta?: { refined?: number };
	refId?: string;
	userId: ObjectId;
}

/** What is stored on a metal order that was looked up. */
interface StoredLookup {
	at: Date;
	byName?: string;
	note: string;
}

type TradesOf = (withdrawal: Withdrawal) => BotMetalTrade[];

const toTrade = (
	row: MetalGems,
	lookup: StoredLookup | undefined
): BotMetalTrade => ({
	confirmedAt: row.createdAt.toISOString(),
	gems: row.delta,
	lookup: lookup
		? {
				at: lookup.at.toISOString(),
				byName: lookup.byName ?? "",
				note: lookup.note,
			}
		: null,
	lookupFrom: new Date(row.createdAt.getTime() + HOLD_MS).toISOString(),
	orderId: row.refId ?? "",
	refined: row.meta?.refined ?? 0,
});

/**
 * The metal trades behind each of these withdrawals, looked up or not:
 * confirmed before the withdrawal was placed, since later gems cannot have paid
 * it. The reads run one after the other.
 */
export async function metalTradesBehind(
	withdrawals: Withdrawal[],
	session?: ClientSession
): Promise<TradesOf> {
	if (withdrawals.length === 0) {
		return () => [];
	}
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
		"tradeLookup",
		opts
	).lean<{ _id: ObjectId; tradeLookup: StoredLookup }[]>();
	const lookups = new Map(lookedUp.map((o) => [String(o._id), o.tradeLookup]));
	return (withdrawal) =>
		rows
			.filter(
				(r) =>
					String(r.userId) === String(withdrawal.userId) &&
					r.createdAt <= orderDate(withdrawal)
			)
			.map((r) => toTrade(r, lookups.get(r.refId ?? "")));
}

/** Every trade behind these withdrawals once: one may stand behind several. */
export const uniqueTrades = (
	withdrawals: Withdrawal[],
	tradesOf: TradesOf
): BotMetalTrade[] => [
	...new Map(
		withdrawals.flatMap((w) => tradesOf(w).map((t) => [t.orderId, t] as const))
	).values(),
];

const isOpen = (trade: BotMetalTrade): boolean => trade.lookup === null;

/** Nobody looked yet, and Steam can still take the trade back. */
const isTooEarly = (trade: BotMetalTrade, now: Date): boolean =>
	isOpen(trade) && new Date(trade.lookupFrom) > now;

/** One of these trades is too early for a look: nothing goes out. */
export const isLookupTooEarly = (trades: BotMetalTrade[], now: Date): boolean =>
	trades.some((t) => isTooEarly(t, now));

const orderIds = (trades: BotMetalTrade[]): string =>
	trades.map((t) => t.orderId).join(", ");

/**
 * When withdrawals go out, by the bot or by hand: 409 while a metal trade
 * behind one of them waits for its look on Steam. Needs the note and the tick
 * for every such trade, then writes the note on the metal orders. Returns the
 * staff log's words for it.
 */
export async function recordLookup(
	withdrawals: Withdrawal[],
	{ lookupNote, metalStillThere = [] }: MetalLookup,
	actor: StaffActor,
	now: Date,
	session: ClientSession
): Promise<string> {
	const trades = uniqueTrades(
		withdrawals,
		await metalTradesBehind(withdrawals, session)
	).filter(isOpen);
	if (trades.length === 0) {
		return "";
	}
	const early = trades.filter((t) => isTooEarly(t, now));
	if (early.length > 0) {
		throw new TradebotError(
			409,
			"LOOKUP_TOO_EARLY",
			`Steam can still take back the metal this player paid with (order ${orderIds(early)}). Look it up ${BOT_GEMS_HOLD_DAYS} days after staff confirmed it. Nothing was changed.`,
			{ details: { metalTrades: early } }
		);
	}
	const ticked = new Set(metalStillThere.map((id) => id.toLowerCase()));
	if (!(lookupNote && trades.every((t) => ticked.has(t.orderId)))) {
		throw new TradebotError(
			409,
			"LOOKUP_REQUIRED",
			`This player has gems from a metal trade that staff confirmed by hand (order ${orderIds(trades)}). Look it up on Steam, write down what it showed and confirm that the metal is still in the account.`,
			{ details: { metalTrades: trades } }
		);
	}
	await ExchangeOrderModel.updateMany(
		{ _id: { $in: trades.map((t) => t.orderId) } },
		{
			$set: {
				tradeLookup: {
					at: now,
					byId: actor.id,
					byName: actor.name,
					note: lookupNote,
				},
			},
		},
		{ session }
	);
	return `; metal order ${orderIds(trades)} looked up on Steam, metal still there: ${lookupNote}`;
}
