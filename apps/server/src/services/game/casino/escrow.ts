// Escrow settlement shared by `casino.mapEnd`, `casino.jackpot.refund`, the
// `session.end` hook and the `game-casino-expire` job. Each function first moves the document out of its
// open state with a conditional update inside the caller's transaction, then
// pays: a second call (duplicate event, concurrent job, retry) finds nothing
// to move and pays nothing.
import {
	GameDuelModel,
	GameJackpotRoundModel,
	GameTowerRunModel,
} from "@hype/db";
import type { JackpotRefund, JackpotRefundReason } from "@hype/game-contract";
import { log } from "evlog";

import { presentOnServer } from "../core/presence";
import type { ObjectId } from "../core/types";
import { payCredits, type Settlement } from "./common";

export interface RefundTotals {
	cents: number;
	count: number;
}

const add = (a: RefundTotals, b: RefundTotals): RefundTotals => ({
	cents: a.cents + b.cents,
	count: a.count + b.count,
});

export const NO_REFUND: RefundTotals = { cents: 0, count: 0 };

/** Jackpot refunds with the refunded entries (log and chat lines). */
export interface JackpotRefundTotals extends RefundTotals {
	refunds: JackpotRefund[];
}

const NO_JACKPOT_REFUND: JackpotRefundTotals = { ...NO_REFUND, refunds: [] };

/** Reasons whose entrants are (or may be) gone: a notice on their next join. */
const AWAY_REASONS: ReadonlySet<JackpotRefundReason> = new Set([
	"disconnect",
	"expired",
	"restart",
]);

/** `[jackpot] refund round=<id> steamid=<id> amount=<cents> reason=<reason>` */
export const jackpotRefundLine = (r: JackpotRefund): string =>
	`[jackpot] refund round=${r.roundId} steamid=${r.steamId} amount=${r.amountCents} reason=${r.reason}`;

/** One log line per refunded entry; call after the transaction committed. */
export function logJackpotRefunds(refunds: readonly JackpotRefund[]): void {
	for (const r of refunds) {
		log.info({
			action: "casino.jackpot.refund",
			amountCents: r.amountCents,
			message: jackpotRefundLine(r),
			reason: r.reason,
			roundId: r.roundId,
			steamId: r.steamId,
		});
	}
}

/**
 * Refund every entry of an open jackpot round (status → refunded) once: the
 * conditional status move inside the caller's transaction is the idempotency
 * key of the round and its entries, so a retry, a duplicate event, a later map
 * end or the job finds nothing to move and pays nothing. `lone`: only while
 * the round has at most one entrant (timeout / disconnect). Entrants not on
 * the server are queued for the `casino.jackpot.refunded` notice.
 */
export async function refundJackpotRound(
	s: Settlement,
	roundId: ObjectId,
	why: JackpotRefundReason,
	now: Date,
	lone = false
): Promise<JackpotRefundTotals> {
	const round = await GameJackpotRoundModel.findOneAndUpdate(
		lone
			? { _id: roundId, "entries.1": { $exists: false }, status: "open" }
			: { _id: roundId, status: "open" },
		{
			$set: {
				lastEventAt: now,
				refundedAt: now,
				refundReason: why,
				status: "refunded",
			},
		},
		{ returnDocument: "before", session: s.session }
	).lean();
	if (!round) {
		return NO_JACKPOT_REFUND;
	}
	const steamIds = [...new Set(round.entries.map((e) => e.steamId))];
	const here =
		AWAY_REASONS.has(why) || steamIds.length === 0
			? new Set<string>()
			: await presentOnServer(round.serverId, steamIds, now, 0);
	const away = steamIds.filter((id) => !here.has(id));
	if (away.length > 0) {
		await GameJackpotRoundModel.updateOne(
			{ _id: round._id },
			{ $set: { noticeSteamIds: away } },
			{ session: s.session }
		);
	}
	let totals: JackpotRefundTotals = { ...NO_REFUND, refunds: [] };
	for (const entry of round.entries) {
		// biome-ignore lint/performance/noAwaitInLoops: one transaction, ordered ledger
		await payCredits(
			{
				...s,
				meta: {
					...s.meta,
					entryEventId: entry.eventId,
					roundId: round.roundId,
					why,
				},
			},
			{ steamId: entry.steamId, userId: entry.userId },
			entry.cents
		);
		totals = {
			...add(totals, { cents: entry.cents, count: 1 }),
			refunds: [
				...totals.refunds,
				{
					amountCents: entry.cents,
					notify: here.has(entry.steamId),
					reason: why,
					roundId: round.roundId,
					steamId: entry.steamId,
				},
			],
		};
	}
	return totals;
}

/** refundJackpotRound for every id in order, summing the refunds. */
export async function refundJackpotRounds(
	s: Settlement,
	ids: readonly ObjectId[],
	why: JackpotRefundReason,
	now: Date,
	lone = false
): Promise<JackpotRefundTotals> {
	let totals = NO_JACKPOT_REFUND;
	for (const id of ids) {
		// biome-ignore lint/performance/noAwaitInLoops: one transaction, ordered ledger
		const r = await refundJackpotRound(s, id, why, now, lone);
		totals = {
			...add(totals, r),
			refunds: [...totals.refunds, ...r.refunds],
		};
	}
	return totals;
}

/** Refund the stake (not the lucky coins) of an active tower run (status → refunded). */
export async function refundTowerRun(
	s: Settlement,
	runId: ObjectId,
	why: string,
	now: Date
): Promise<RefundTotals> {
	const run = await GameTowerRunModel.findOneAndUpdate(
		{ _id: runId, status: "active" },
		{
			$set: {
				endedAt: now,
				lastEventAt: now,
				refundReason: why,
				status: "refunded",
			},
		},
		{ returnDocument: "before", session: s.session }
	).lean();
	if (!run) {
		return NO_REFUND;
	}
	await payCredits(
		{ ...s, meta: { ...s.meta, runId: String(run._id), why } },
		{ steamId: run.steamId, userId: run.userId },
		run.stakeCents
	);
	return { cents: run.stakeCents, count: 1 };
}

/** Cancel an open duel and refund the challenger's escrowed stake (status → cancelled). */
export async function cancelDuel(
	s: Settlement,
	duelId: ObjectId,
	why: string,
	now: Date
): Promise<RefundTotals> {
	const duel = await GameDuelModel.findOneAndUpdate(
		{ _id: duelId, status: "open" },
		{
			$set: {
				cancelReason: why,
				endedAt: now,
				lastEventAt: now,
				status: "cancelled",
			},
		},
		{ returnDocument: "before", session: s.session }
	).lean();
	if (!duel) {
		return NO_REFUND;
	}
	await payCredits(
		{ ...s, meta: { ...s.meta, duelId: String(duel._id), why } },
		{ steamId: duel.challengerSteamId, userId: duel.challengerUserId },
		duel.stakeCents
	);
	return { cents: duel.stakeCents, count: 1 };
}

/** Apply `fn` to every id in order, summing the refunds. */
export async function refundAll(
	ids: readonly ObjectId[],
	fn: (id: ObjectId) => Promise<RefundTotals>
): Promise<RefundTotals> {
	let totals = NO_REFUND;
	for (const id of ids) {
		// biome-ignore lint/performance/noAwaitInLoops: one transaction, ordered ledger
		totals = add(totals, await fn(id));
	}
	return totals;
}
