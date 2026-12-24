// The withdrawal requirements (../commerce/withdrawal-rules, titantf/titan#1695)
// for orders that exist already: checked again when the bot takes one and right
// before it makes the offer, asked about while that offer is open, and listed
// for staff. An order that no longer meets them is never refunded or closed
// here; it waits for staff, or for the bot to take the open offer back.
//
// Steam is asked before any transaction. When it does not answer, nothing is
// sent: an order that lacks only that answer keeps its place in the line.
import type { WithdrawalRequirement } from "@hype/contracts/withdrawal-requirements";
import { ExchangeOrderModel } from "@hype/db";
import { isoOrNull } from "@hype/db/lib/created-at";

import {
	STEAM_BAN_MAX_AGE_MS,
	type SteamBanState,
	steamBanState,
	storedSteamChecks,
} from "../commerce/steam-bans";
import type { ClientSession } from "../commerce/types";
import { checkOf } from "../commerce/withdrawal-delivery";
import { checkWithdrawals, notMet } from "../commerce/withdrawal-rules";
import {
	conflict,
	kindFilter,
	type PayoutOrderLean,
	WITHDRAWAL,
} from "./payout-order";

/** Metal is about to leave: a Steam answer from the order page is too old. */
const SEND_MAX_AGE_MS = 60_000;

type SteamBans = ReadonlyMap<string, SteamBanState>;

/**
 * The approved withdrawal that is next in line. Only a bot that asks for
 * `items` is given one of picked items; others are passed over for it.
 */
export const nextApproved = (
	items: boolean,
	session?: ClientSession
): Promise<PayoutOrderLean | null> =>
	ExchangeOrderModel.findOne(
		{ ...WITHDRAWAL, ...kindFilter(items), "payout.state": "approved" },
		null,
		session ? { session } : {}
	)
		.sort({ "payout.approvedAt": 1, _id: 1 })
		.lean<PayoutOrderLean>();

/** Steam's bans of the order's account. May ask Steam: never in a transaction. */
export async function steamBansOf(
	order: PayoutOrderLean,
	maxAgeMs = SEND_MAX_AGE_MS
): Promise<SteamBans> {
	const steamId = order.steamId ?? "";
	return new Map([[steamId, await steamBanState(steamId, maxAgeMs)]]);
}

/**
 * met: every requirement. waiting: nothing is missing, but Steam gave no
 * answer about this account just now. Anything else is missing.
 */
async function requirementsNow(
	order: PayoutOrderLean,
	steam: SteamBans,
	now: Date,
	session?: ClientSession
): Promise<"met" | "missing" | "waiting"> {
	const [list] = await checkWithdrawals([checkOf(order)], steam, now, session);
	const open = notMet(list);
	if (open.length === 0) {
		return "met";
	}
	const noAnswer =
		steam.get(order.steamId ?? "") === "unknown" &&
		open.every((r) => r.key === "steamBan" && r.state === "unknown");
	return noAnswer ? "waiting" : "missing";
}

/**
 * At the claim: may the bot take the order now? False while only Steam's
 * answer is missing: the order stays approved and the bot's next question
 * tries again, so an outage at Steam does not empty the line. 409 sends an
 * order that lacks a requirement to staff, like a changed trade link does.
 */
export async function assertRequirements(
	order: PayoutOrderLean,
	steam: SteamBans,
	now: Date,
	session: ClientSession
): Promise<boolean> {
	const state = await requirementsNow(order, steam, now, session);
	if (state === "missing") {
		throw conflict(
			"REQUIREMENTS",
			"The player does not meet the withdrawal requirements"
		);
	}
	return state === "met";
}

/** Right before the offer. Only answers: the bot's release moves the order. */
export const stillAllowed = async (
	order: PayoutOrderLean,
	now: Date
): Promise<boolean> =>
	(await requirementsNow(order, await steamBansOf(order), now)) === "met";

/**
 * While the sent offer waits for the player: does it have to come back? Only a
 * requirement that is really missing says so. What could not be checked (Steam
 * gave no answer) does not, and neither does a switch that went off: offers
 * that are out are followed to their end.
 */
export async function payoutRefused(
	orderId: string,
	tradeOfferId: string,
	now = new Date()
): Promise<{ ready: false; refused: boolean }> {
	const order = await ExchangeOrderModel.findOne({
		_id: orderId,
		...WITHDRAWAL,
		"payout.state": "sent",
		"payout.tradeOfferId": tradeOfferId,
	}).lean<PayoutOrderLean>();
	if (!order) {
		return { ready: false, refused: false };
	}
	// The bot asks every minute: Steam's answer may be some minutes old here.
	const steam = await steamBansOf(order, STEAM_BAN_MAX_AGE_MS);
	const [list] = await checkWithdrawals([checkOf(order)], steam, now);
	return {
		ready: false,
		refused: notMet(list).some((r) => r.state === "missing"),
	};
}

/** One order of the staff list: what is not met, by which answer of Steam. */
interface ListedRequirements {
	/** Not met, or not checked (`unknown`). Empty on a closed order. */
	missing: WithdrawalRequirement[];
	/** When Steam last answered about the account. */
	steamCheckedAt: string | null;
}

/**
 * What the player of each open order does not meet right now, for the staff
 * list. Reads the last stored Steam answer and never asks Steam.
 */
export async function missingRequirements(
	orders: PayoutOrderLean[],
	now: Date
): Promise<(orderId: unknown) => ListedRequirements> {
	const open = orders.filter((o) => o.status === WITHDRAWAL.status);
	const { bans, checkedAt } = await storedSteamChecks(
		open.flatMap((o) => (o.steamId ? [o.steamId] : []))
	);
	const lists = await checkWithdrawals(open.map(checkOf), bans, now);
	const listed = new Map(
		open.map((o, i) => [
			String(o._id),
			{
				missing: notMet(lists[i]),
				steamCheckedAt: isoOrNull(checkedAt.get(o.steamId ?? "")),
			},
		])
	);
	return (orderId) =>
		listed.get(String(orderId)) ?? { missing: [], steamCheckedAt: null };
}
