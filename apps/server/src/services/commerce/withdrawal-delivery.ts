// The withdrawal requirements (./withdrawal-rules, titantf/titan#1695) on a
// withdrawal that staff hand over themselves: what the player does not meet
// now, and the staff member's word that they saw it. The bot's own check is in
// ../tradebot/payout-requirements.
//
// Steam is asked before the transaction that closes the order. An account it
// says nothing about counts as not checked, never as fine.
import { unmetRequirementsText } from "@hype/contracts/withdrawal-limits";
import type {
	SeenRequirements,
	WithdrawalRequirement,
} from "@hype/contracts/withdrawal-requirements";
import { ProfileModel } from "@hype/db";

import { SCRAP_PER_REFINED } from "./constants";
import { CommerceError } from "./errors";
import { type ExchangeOrderLean, orderDate } from "./exchange";
import { refundGemsOf } from "./order-settle";
import {
	STEAM_BAN_MAX_AGE_MS,
	type SteamBanState,
	steamBanState,
	storedSteamChecks,
} from "./steam-bans";
import type { ClientSession, ObjectId } from "./types";
import {
	checkWithdrawals,
	notMet,
	type WithdrawalCheck,
} from "./withdrawal-rules";

type Order = Pick<
	ExchangeOrderLean,
	| "_id"
	| "amount"
	| "date"
	| "gemsSpent"
	| "gemsWithdrawable"
	| "type"
	| "userId"
>;
type SteamBans = ReadonlyMap<string, SteamBanState>;

/** A withdrawal, and what its player does not meet now. */
export interface UnmetWithdrawal {
	id: string;
	missing: WithdrawalRequirement[];
	userId: string;
}

/** An order that exists, as the rules read it. */
export const checkOf = (order: Order): WithdrawalCheck => ({
	gems: refundGemsOf(order),
	order: {
		gemsWithdrawable: order.gemsWithdrawable ?? null,
		id: order._id,
		placedAt: orderDate(order),
	},
	refined: order.amount / SCRAP_PER_REFINED,
	userId: order.userId,
});

export const isWithdrawal = (order: Pick<Order, "type">): boolean =>
	order.type === "Withdraw Gems";

async function steamIdsOf(userIds: ObjectId[]): Promise<string[]> {
	const profiles = await ProfileModel.find(
		{ userId: { $in: userIds } },
		"steamId"
	).lean<{ steamId?: string }[]>();
	return profiles.flatMap((p) => (p.steamId ? [p.steamId] : []));
}

/** Steam's bans of these players. May ask Steam: never in a transaction. */
export async function askSteamBans(userIds: ObjectId[]): Promise<SteamBans> {
	const steamIds = await steamIdsOf(userIds);
	return new Map(
		await Promise.all(
			steamIds.map(
				async (id) =>
					[id, await steamBanState(id, STEAM_BAN_MAX_AGE_MS)] as const
			)
		)
	);
}

/** The withdrawals among `orders` whose player does not meet everything now. */
export async function unmetWithdrawals(
	orders: Order[],
	steam: SteamBans,
	now: Date,
	session?: ClientSession
): Promise<UnmetWithdrawal[]> {
	const withdrawals = orders.filter(isWithdrawal);
	const lists = await checkWithdrawals(
		withdrawals.map(checkOf),
		steam,
		now,
		session
	);
	return withdrawals.flatMap((o, i) => {
		const missing = notMet(lists[i]);
		return missing.length > 0
			? [{ id: String(o._id), missing, userId: String(o.userId) }]
			: [];
	});
}

/** The staff queue's view of the players with an open withdrawal. */
interface QueueChecks {
	/** When Steam last answered, by SteamID64. */
	steamCheckedAt: Map<string, Date>;
	/** What is not met, by user id. */
	unmet: Map<string, WithdrawalRequirement[]>;
}

/**
 * What each player of these withdrawals does not meet, once per requirement,
 * for the staff queue. Reads the last stored Steam answer, never asks Steam:
 * the list shows how old that answer is.
 */
export async function unmetByPlayer(
	orders: Order[],
	now: Date
): Promise<QueueChecks> {
	const { bans, checkedAt } = await storedSteamChecks(
		await steamIdsOf(orders.map((o) => o.userId))
	);
	const byPlayer = new Map<string, WithdrawalRequirement[]>();
	for (const { missing, userId } of await unmetWithdrawals(orders, bans, now)) {
		const list = byPlayer.get(userId) ?? [];
		const known = new Set(list.map((r) => r.key));
		byPlayer.set(userId, [
			...list,
			...missing.filter((r) => !known.has(r.key)),
		]);
	}
	return { steamCheckedAt: checkedAt, unmet: byPlayer };
}

/**
 * 409 until staff say that they saw what is not met. Something that turned up
 * since (Steam answered with a ban, or the player placed another withdrawal)
 * is shown to them first.
 */
export function assertUnmetSeen(
	unmet: UnmetWithdrawal[],
	seen: SeenRequirements = []
): void {
	const known = new Set(
		seen.map((s) => `${s.orderId.toLowerCase()}:${s.key}:${s.state}`)
	);
	const isSeen = ({ id, missing }: UnmetWithdrawal) =>
		missing.every((r) => known.has(`${id}:${r.key}:${r.state}`));
	if (!unmet.every(isSeen)) {
		throw new CommerceError(
			409,
			"REQUIREMENTS_NOT_MET",
			`The player does not meet the withdrawal requirements: ${[...new Set(unmet.map((u) => unmetRequirementsText(u.missing)))].join("; ")}. Confirm that you deliver it anyway.`,
			{ details: { orders: unmet.map(({ id, missing }) => ({ id, missing })) } }
		);
	}
}

/** The staff log's words for a withdrawal delivered all the same. */
export const unmetNote = (unmet: UnmetWithdrawal[]): string =>
	unmet.length === 0
		? ""
		: `; delivered although the player did not meet the requirements: ${unmet
				.map((u) => `${u.id} (${unmetRequirementsText(u.missing)})`)
				.join(", ")}`;
