// The two parts of a gem balance (titantf/titan#524). `Profile.gems` is all a
// player has; `Profile.gemsWithdrawable` is the part that can leave the site
// as TF2 items: gems that were bought with TF2 items or earned by playing. The
// rest is for spending here: gems bought by card (a chargeback can come weeks
// later), gems from other players, chance games, and every source this file
// does not name. Spending takes the spend-only part first, a withdrawal takes
// only the withdrawable part, and a refund goes back to the part that paid.
// ./wallet.ts moves both in one write; each ledger row keeps its share.
import type { ClientSession, Types } from "mongoose";

import { LedgerEntryModel, ProfileModel } from "../models/core";

type Id = string | Types.ObjectId;
type Session = ClientSession | null | undefined;

/** Takes gems out as TF2 items: only from the withdrawable part. */
export const GEM_WITHDRAWAL = "exchange.withdraw";

/** Gems of a payment that was taken back, now or as a debt: bought gems go first. */
const TAKES_BACK_BOUGHT: ReadonlySet<string> = new Set([
	"exchange.bot-reversed",
	"exchange.owed-paid",
]);

const SUPPLY_REFUNDS: ReadonlySet<string> = new Set([
	"supply.cancel",
	"supply.refund",
]);

/** Gems of an earlier payment coming back. */
const REFUNDS: ReadonlySet<string> = new Set([
	"event.refund",
	"exchange.cancel",
	"exchange.refund",
	"game:contracts.entryFeeReturn",
	"hire.refund",
	...SUPPLY_REFUNDS,
]);

/** Bought with TF2 items, or earned by playing. Anything that is not here is spend-only. */
const WITHDRAWABLE: ReadonlySet<string> = new Set([
	// Bought with TF2 items.
	"exchange.bot-gems",
	"exchange.buy",
	// Earned on the game servers.
	"community.reward",
	"game:battlepass.levelUp",
	"game:bossDefeated",
	"game:challenges.completed",
	"game:challenges.quick.win",
	"game:challenges.winRun",
	"game:contracts.turnIn",
	"game:legends.loot",
	"game:levelUp",
	"game:missions.complete",
	"game:mvmChallenge",
	"game:mvmRating",
	"game:mvmRecord",
	"game:playtime",
	"game:quests.completed",
	"game:roundWon",
	"game:sidequests.complete",
	"game:streak.day",
	"game:teamcontracts.complete",
	"legends.loot",
	"season.reward",
	"site:challenges.winRun",
	"site:groupquests.completed",
	// Demo data only.
	"seed.demo",
]);
const WITHDRAWABLE_PREFIXES = ["game:loot:", "game:weekly-"] as const;
/**
 * Picked up in game, but out of a Piñata: that is bought with credits, which
 * can be won in a game of chance.
 */
const PINATA_LOOT = "game:loot:pinata";

/** Whether gems that came in for this reason may leave as TF2 items. */
export const isWithdrawableSource = (reason: string): boolean =>
	reason !== PINATA_LOOT &&
	(WITHDRAWABLE.has(reason) ||
		WITHDRAWABLE_PREFIXES.some((prefix) => reason.startsWith(prefix)));

export interface GemParts {
	/** The whole balance. */
	gems: number;
	/** The part of it that can be withdrawn. */
	withdrawable: number;
}

/** One change of a gem balance, as the ledger stores it. */
export interface GemMove {
	delta: number;
	meta?: unknown;
	reason: string;
	refId?: string | null;
	refType?: string | null;
}

/**
 * The withdrawable part after a move. `paid` is what the refunded payment took
 * from it. Below zero: a withdrawal asks for more than the part holds.
 */
export function withdrawableAfter(
	{ gems, withdrawable }: GemParts,
	{ delta, reason }: GemMove,
	paid = 0
): number {
	if (delta >= 0) {
		if (REFUNDS.has(reason)) {
			return withdrawable + Math.min(delta, Math.max(0, paid));
		}
		return isWithdrawableSource(reason) ? withdrawable + delta : withdrawable;
	}
	if (reason === GEM_WITHDRAWAL) {
		return withdrawable + delta;
	}
	if (TAKES_BACK_BOUGHT.has(reason)) {
		return Math.max(0, withdrawable + delta);
	}
	return Math.min(withdrawable, gems + delta);
}

/** The document that names the payment: of a refund, the one it gives back. */
function paymentOf({ meta, reason, refId, refType }: GemMove) {
	// A Supply Store order is paid as a purchase and refunded as an order.
	const purchaseId = SUPPLY_REFUNDS.has(reason)
		? (meta as { purchaseId?: unknown } | null | undefined)?.purchaseId
		: null;
	if (purchaseId) {
		return { refId: String(purchaseId), refType: "ShopPurchase" };
	}
	return refId && refType ? { refId, refType } : null;
}

const paymentKey = (move: GemMove): string | null => {
	const payment = paymentOf(move);
	return payment ? `${payment.refType}:${payment.refId}` : null;
};

interface Counted {
	/** What each payment still has from the withdrawable part. */
	paid: Map<string, number>;
	withdrawable: number;
}

/**
 * Replay a player's gem rows, oldest first. What they had before the first row
 * has no known source, so it is spend-only.
 */
export function countRows(
	rows: readonly (GemMove & { balanceAfter: number })[]
): Counted {
	const paid = new Map<string, number>();
	let withdrawable = 0;
	for (const row of rows) {
		const gems = Math.max(0, row.balanceAfter - row.delta);
		const before = Math.min(withdrawable, gems);
		const key = paymentKey(row);
		const had = key ? (paid.get(key) ?? 0) : 0;
		const after = withdrawableAfter({ gems, withdrawable: before }, row, had);
		withdrawable = Math.max(0, Math.min(after, row.balanceAfter));
		if (key && (row.delta < 0 || REFUNDS.has(row.reason))) {
			paid.set(key, had + before - withdrawable);
		}
	}
	return { paid, withdrawable };
}

const countLedger = async (userId: Id, session: Session): Promise<Counted> =>
	countRows(
		await LedgerEntryModel.find(
			{ currency: "gems", userId },
			{ balanceAfter: 1, delta: 1, meta: 1, reason: 1, refId: 1, refType: 1 },
			{ session }
		)
			.sort({ createdAt: 1, _id: 1 })
			.lean<(GemMove & { balanceAfter: number })[]>()
	);

/** What the payment behind a refund took from the withdrawable part. */
async function paidFrom(
	userId: Id,
	move: GemMove,
	session: Session
): Promise<number> {
	const payment = REFUNDS.has(move.reason) ? paymentOf(move) : null;
	if (!payment) {
		return 0;
	}
	const rows = await LedgerEntryModel.find(
		{ currency: "gems", userId, ...payment },
		{ delta: 1, gemsWithdrawable: 1 },
		{ session }
	).lean<{ delta: number; gemsWithdrawable?: number | null }[]>();
	// Paid before rows kept their share: count it.
	if (rows.some((r) => r.delta < 0 && typeof r.gemsWithdrawable !== "number")) {
		const { paid } = await countLedger(userId, session);
		return paid.get(`${payment.refType}:${payment.refId}`) ?? 0;
	}
	return -rows.reduce((sum, r) => sum + (r.gemsWithdrawable ?? 0), 0);
}

interface GemProfile {
	gems?: number | null;
	gemsWithdrawable?: number | null;
	userId: Types.ObjectId;
}
const GEM_FIELDS = { gems: 1, gemsWithdrawable: 1, userId: 1 } as const;

/** Both parts of a profile. A balance nobody split yet is counted from its ledger. */
async function partsOf(
	{ gems, gemsWithdrawable, userId }: GemProfile,
	session: Session
): Promise<GemParts> {
	const all = gems ?? 0;
	const part =
		typeof gemsWithdrawable === "number"
			? gemsWithdrawable
			: (await countLedger(userId, session)).withdrawable;
	return { gems: all, withdrawable: Math.max(0, Math.min(part, all)) };
}

/**
 * The withdrawable part before and after a move, read in the wallet's own
 * transaction. Null without a profile or enough gems: the wallet refuses it.
 */
export async function moveGemParts(
	userId: Id,
	move: GemMove,
	session: ClientSession
): Promise<{ after: number; before: number } | null> {
	const profile = await ProfileModel.findOne({ userId }, GEM_FIELDS, {
		session,
	}).lean<GemProfile>();
	if (!profile || (profile.gems ?? 0) + move.delta < 0) {
		return null;
	}
	const parts = await partsOf(profile, session);
	const paid = await paidFrom(userId, move, session);
	return {
		after: withdrawableAfter(parts, move, paid),
		before: parts.withdrawable,
	};
}

/**
 * How many gems each player can withdraw as TF2 items, by user id. Pass the
 * session of a running transaction to read what it has written so far.
 */
export async function withdrawableGemsOf(
	userIds: readonly Id[],
	session?: ClientSession | null
): Promise<Map<string, number>> {
	const profiles = await ProfileModel.find(
		{ userId: { $in: [...userIds] } },
		GEM_FIELDS,
		{ session }
	).lean<GemProfile[]>();
	const found = new Map<string, number>();
	for (const profile of profiles) {
		// biome-ignore lint/performance/noAwaitInLoops: reads share one transaction session
		const { withdrawable } = await partsOf(profile, session);
		found.set(String(profile.userId), withdrawable);
	}
	return found;
}
