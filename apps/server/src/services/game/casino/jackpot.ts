// In-game jackpot (legacy titan/casino/jackpot.sp, rows 156–157): deposits
// of Lucky Coins (#1770) are held in this server's open round; the draw picks
// the winner weighted by deposit with a provably-fair roll and pays the whole
// pot. Rounds from before hold credits and end or are refunded in credits.
// `casino.jackpot.refund` (#1254) refunds a round nobody joined in time, a
// round whose only entrant left, or every open round after a restart.
import { GameJackpotRoundModel } from "@hype/db";
import { pickWeighted, roll } from "@hype/db/lib/fair";
import {
	JACKPOT_MAX_ENTRANTS,
	JACKPOT_MIN_ENTRANTS,
	type JackpotCurrent,
	type JackpotDepositPayload,
	type JackpotDepositResult,
	type JackpotDrawPayload,
	type JackpotDrawResult,
	type JackpotRefundPayload,
	type JackpotRefundResult,
} from "@hype/game-contract";

import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";
import {
	actor,
	commitSeed,
	eventSettlement,
	namesOf,
	payOut,
	requireCoins,
	requireMaySendCredits,
	requireMayTrade,
	requireOpenStakes,
	takeStake,
} from "./common";
import { logJackpotRefunds, refundJackpotRounds } from "./escrow";

const chanceBp = (deposit: number, total: number) =>
	total > 0 ? Math.round((deposit * 10_000) / total) : 0;

/** A deposit's weight: a round holds Lucky Coins or (before #1770) credits, never both. */
const weightOf = (e: { cents: number; coins?: number | null }) =>
	e.cents + (e.coins ?? 0);

export async function applyJackpotDeposit(
	ctx: EventCtx,
	p: JackpotDepositPayload
): Promise<JackpotDepositResult> {
	const me = actor(ctx);
	const cents = p.amountCents ?? 0;
	const coins = p.coins ?? 0;
	requireOpenStakes(ctx, cents);
	await requireMayTrade(ctx, me);
	await requireMaySendCredits(ctx, me, cents);
	const { session } = ctx;
	const serverId = ctx.server._id;
	const other = await GameJackpotRoundModel.findOne(
		{ roundId: { $ne: p.roundId }, serverId, status: "open" },
		{ roundId: 1 },
		{ session }
	).lean();
	if (other) {
		ctx.reject(
			"ROUND_MISMATCH",
			`Round ${other.roundId} is still open on this server`
		);
	}
	const existing = await GameJackpotRoundModel.findOne(
		{ roundId: p.roundId, serverId },
		{ entries: 1, status: 1, totalCents: 1 },
		{ session }
	).lean();
	if (existing) {
		if (existing.status !== "open") {
			ctx.reject("ROUND_CLOSED", "This jackpot round has ended");
		}
		if (existing.entries.length > 0 && existing.totalCents > 0 !== cents > 0) {
			ctx.reject("ROUND_CLOSED", "This round holds another currency");
		}
		if (existing.entries.some((e) => String(e.userId) === String(me.userId))) {
			ctx.reject("ALREADY_ENTERED", "You already entered this round");
		}
		if (existing.entries.length >= JACKPOT_MAX_ENTRANTS) {
			ctx.reject("ROUND_FULL", "This jackpot round is full");
		}
	} else {
		await GameJackpotRoundModel.updateOne(
			{ roundId: p.roundId, serverId },
			{
				$setOnInsert: {
					...commitSeed(p.roundId),
					entries: [],
					installId: ctx.install.installId,
					lastEventAt: ctx.occurredAt,
					map: "",
					roundId: p.roundId,
					serverId,
					startedAt: ctx.occurredAt,
					status: "open",
					totalCents: 0,
					totalCoins: 0,
				},
			},
			{ session, upsert: true }
		);
	}
	const s = eventSettlement(ctx, { roundId: p.roundId });
	await requireCoins(ctx, me, coins);
	const balances = await takeStake(s, me, cents, coins);
	const name = ctx.profile?.name ?? "";
	const round = await GameJackpotRoundModel.findOneAndUpdate(
		{
			[`entries.${JACKPOT_MAX_ENTRANTS - 1}`]: { $exists: false },
			"entries.userId": { $ne: me.userId },
			roundId: p.roundId,
			serverId,
			status: "open",
		},
		{
			$inc: { totalCents: cents, totalCoins: coins },
			$max: { lastEventAt: ctx.occurredAt },
			$push: {
				entries: {
					cents,
					coins,
					eventId: ctx.eventId,
					name,
					steamId: me.steamId,
					userId: me.userId,
				},
			},
		},
		{ returnDocument: "after", session }
	).lean();
	if (!round) {
		// Changed between the read and the write (another deposit, a draw).
		return ctx.retry("ROUND_CHANGED", 500);
	}
	const { totalCents } = round;
	const totalCoins = round.totalCoins ?? 0;
	ctx.audit({ roundId: p.roundId, totalCents, totalCoins });
	return {
		balanceCents: balances.credits,
		balanceCoins: balances.luckycoins,
		chanceBp: chanceBp(cents + coins, totalCents + totalCoins),
		depositCents: cents,
		depositCoins: coins,
		entrants: round.entries.length,
		roundId: p.roundId,
		started: round.entries.length === 1,
		totalCents,
		totalCoins,
	};
}

export async function applyJackpotDraw(
	ctx: EventCtx,
	p: JackpotDrawPayload
): Promise<JackpotDrawResult> {
	const { session } = ctx;
	const round = await GameJackpotRoundModel.findOne(
		{ roundId: p.roundId, serverId: ctx.server._id },
		null,
		{ session }
	)
		.select("+serverSeed")
		.lean();
	if (!round) {
		return ctx.reject("ROUND_NOT_FOUND", "Unknown jackpot round");
	}
	if (round.status !== "open") {
		ctx.reject("ROUND_CLOSED", "This jackpot round has ended");
	}
	if (round.entries.length < JACKPOT_MIN_ENTRANTS) {
		ctx.reject("NOT_ENOUGH_ENTRANTS", "A draw needs two entrants");
	}
	const nonce = round.entries.length;
	const rand = roll(round.serverSeed, round.clientSeed, nonce);
	const winner = pickWeighted(round.entries, weightOf, rand);
	const { totalCents } = round;
	const totalCoins = round.totalCoins ?? 0;
	const closed = await GameJackpotRoundModel.findOneAndUpdate(
		// A deposit since the read adds an entry.
		{ _id: round._id, entries: { $size: nonce }, status: "open" },
		{
			$set: {
				drawEventId: ctx.eventId,
				drawnAt: ctx.occurredAt,
				lastEventAt: ctx.occurredAt,
				status: "drawn",
				winnerSteamId: winner.steamId,
				winnerUserId: winner.userId,
			},
		},
		{ session }
	).lean();
	if (!closed) {
		return ctx.retry("ROUND_CHANGED", 500);
	}
	await payOut(
		eventSettlement(ctx, { roundId: p.roundId }),
		{ steamId: winner.steamId, userId: winner.userId },
		{ cents: totalCents, coins: totalCoins }
	);
	// Only the other entrants' deposits move between players.
	ctx.budget("p2pTransfersCents", totalCents - winner.cents);
	const names = await namesOf([winner.steamId], session);
	ctx.notice(winner.steamId, "casino.jackpot.won", {
		roundId: p.roundId,
		totalCents,
		totalCoins,
	});
	ctx.audit({ roundId: p.roundId, winnerSteamId: winner.steamId });
	return {
		chanceBp: chanceBp(weightOf(winner), totalCents + totalCoins),
		entrants: round.entries.length,
		proof: {
			clientSeed: round.clientSeed,
			nonce,
			serverSeed: round.serverSeed,
			serverSeedHash: round.serverSeedHash,
		},
		roundId: p.roundId,
		totalCents,
		totalCoins,
		winnerDepositCents: winner.cents,
		winnerDepositCoins: winner.coins ?? 0,
		winnerName: names.get(winner.steamId) || winner.name || "",
		winnerSteamId: winner.steamId,
	};
}

export async function applyJackpotRefund(
	ctx: EventCtx,
	p: JackpotRefundPayload
): Promise<JackpotRefundResult> {
	const { session } = ctx;
	const serverId = ctx.server._id;
	const s = eventSettlement(ctx, { reason: p.reason });
	let roundIds: ObjectId[];
	if (p.reason === "restart") {
		// Every round the server left open before it came back up.
		const open = await GameJackpotRoundModel.find(
			{ serverId, startedAt: { $lte: ctx.occurredAt }, status: "open" },
			{ _id: 1 },
			{ session }
		).lean();
		roundIds = open.map((r) => r._id);
	} else {
		const round = await GameJackpotRoundModel.findOne(
			{ roundId: p.roundId, serverId },
			{ entries: 1, status: 1 },
			{ session }
		).lean();
		if (!round) {
			return ctx.reject("ROUND_NOT_FOUND", "Unknown jackpot round");
		}
		if (round.status !== "open") {
			// Drawn or already refunded: nothing left to refund (idempotent).
			return {
				reason: p.reason,
				refundedCents: 0,
				refundedCoins: 0,
				refunds: [],
			};
		}
		if (round.entries.length >= JACKPOT_MIN_ENTRANTS) {
			ctx.reject("NOT_REFUNDABLE", "A second player joined this round");
		}
		if (p.reason === "disconnect" && round.entries[0]?.steamId !== p.steamId) {
			ctx.reject("NOT_REFUNDABLE", "The leaver is not this round's entrant");
		}
		roundIds = [round._id];
	}
	const why = p.reason;
	const totals = await refundJackpotRounds(
		s,
		roundIds,
		why,
		ctx.occurredAt,
		why !== "restart"
	);
	ctx.afterCommit(() => logJackpotRefunds(totals.refunds));
	ctx.audit({ jackpotEntries: totals.count, reason: why });
	return {
		reason: why,
		refundedCents: totals.cents,
		refundedCoins: totals.coins,
		refunds: totals.refunds,
	};
}

/** This server's open round (the plugin resumes its HUD after a reload). */
export async function currentJackpot(
	serverId: ObjectId
): Promise<JackpotCurrent> {
	const round = await GameJackpotRoundModel.findOne({
		serverId,
		status: "open",
	})
		.sort({ startedAt: -1 })
		.lean();
	if (!round) {
		return { round: null };
	}
	return {
		round: {
			entries: round.entries.map((e) => ({
				cents: e.cents,
				coins: e.coins ?? 0,
				name: e.name ?? "",
				steamId: e.steamId,
			})),
			roundId: round.roundId,
			serverSeedHash: round.serverSeedHash,
			totalCents: round.totalCents,
			totalCoins: round.totalCoins ?? 0,
		},
	};
}
