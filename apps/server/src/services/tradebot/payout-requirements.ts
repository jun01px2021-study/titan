// The withdrawal requirements (../commerce/withdrawal-rules, titantf/titan#1695)
// for orders that exist already: checked again when the bot takes one and right
// before it makes the offer, and listed for staff. An order that no longer
// meets them is never refunded or closed here; it waits for staff.
//
// Steam is asked before any transaction. When it does not answer, the order
// counts as not allowed.
import type { WithdrawalRequirement } from "@hype/contracts/withdrawal-requirements";
import { ExchangeOrderModel } from "@hype/db";

import { SCRAP_PER_REFINED } from "../commerce/constants";
import { orderDate } from "../commerce/exchange";
import {
	type SteamBanState,
	steamBanState,
	storedSteamBans,
} from "../commerce/steam-bans";
import type { ClientSession } from "../commerce/types";
import {
	checkWithdrawals,
	type WithdrawalCheck,
} from "../commerce/withdrawal-rules";
import { conflict, type PayoutOrderLean, WITHDRAWAL } from "./payout-order";

/** Metal is about to leave: a Steam answer from the order page is too old. */
const SEND_MAX_AGE_MS = 60_000;

type SteamBans = ReadonlyMap<string, SteamBanState>;

const checkOf = (order: PayoutOrderLean): WithdrawalCheck => ({
	order: { id: order._id, placedAt: orderDate(order) },
	refined: order.amount / SCRAP_PER_REFINED,
	userId: order.userId,
});

/** The approved withdrawal that is next in line. */
export const nextApproved = (
	session?: ClientSession
): Promise<PayoutOrderLean | null> =>
	ExchangeOrderModel.findOne(
		{ ...WITHDRAWAL, "payout.state": "approved" },
		null,
		session ? { session } : {}
	)
		.sort({ "payout.approvedAt": 1, _id: 1 })
		.lean<PayoutOrderLean>();

/** Steam's bans of the order's account. May ask Steam: never in a transaction. */
export async function steamBansOf(order: PayoutOrderLean): Promise<SteamBans> {
	const steamId = order.steamId ?? "";
	return new Map([[steamId, await steamBanState(steamId, SEND_MAX_AGE_MS)]]);
}

async function meetsRequirements(
	order: PayoutOrderLean,
	steam: SteamBans,
	now: Date,
	session?: ClientSession
): Promise<boolean> {
	const [list] = await checkWithdrawals([checkOf(order)], steam, now, session);
	return list?.every((r) => r.state === "met") ?? false;
}

/** At the claim: 409 sends the order to staff like a changed trade link does. */
export async function assertRequirements(
	order: PayoutOrderLean,
	steam: SteamBans,
	now: Date,
	session: ClientSession
): Promise<void> {
	if (!(await meetsRequirements(order, steam, now, session))) {
		throw conflict(
			"REQUIREMENTS",
			"The player does not meet the withdrawal requirements"
		);
	}
}

/** Right before the offer. Only answers: the bot's release moves the order. */
export const stillAllowed = async (
	order: PayoutOrderLean,
	now: Date
): Promise<boolean> =>
	await meetsRequirements(order, await steamBansOf(order), now);

/**
 * What the player of each open order is missing right now, for the staff list.
 * Reads the last stored Steam answer and never asks Steam.
 */
export async function missingRequirements(
	orders: PayoutOrderLean[],
	now: Date
): Promise<(orderId: unknown) => WithdrawalRequirement[]> {
	const open = orders.filter((o) => o.status === WITHDRAWAL.status);
	const steam = await storedSteamBans(
		open.flatMap((o) => (o.steamId ? [o.steamId] : []))
	);
	const lists = await checkWithdrawals(open.map(checkOf), steam, now);
	const missing = new Map(
		open.map((o, i) => [
			String(o._id),
			(lists[i] ?? []).filter((r) => r.state === "missing"),
		])
	);
	return (orderId) => missing.get(String(orderId)) ?? [];
}
