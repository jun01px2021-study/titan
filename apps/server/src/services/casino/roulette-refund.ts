// Refunds of roulette rounds (#848). The weekly Lucky Coins reset ends every
// open round without a spin and gives the coins back first, like coinflips and
// the Super Jackpot (../coinflip/return-held-coins.ts).
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	NotificationModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { returnCoins } from "../coinflip/escrow";
import {
	invalidateRoulette,
	openRound,
	ROULETTE,
	type RoundRow,
	rouletteRef,
	type SeatRow,
} from "./roulette";
import type { ObjectId, Session } from "./types";

async function refund(
	roundId: ObjectId,
	now: Date,
	message: string,
	session: Session
): Promise<boolean> {
	const end = { settledAt: now, status: "refunded" as const };
	const round = await CasinoTableRoundModel.findOneAndUpdate(
		{ _id: roundId, status: "open" },
		{ $set: end },
		{ session }
	).lean<RoundRow>();
	if (!round) {
		return false;
	}
	const seats = await CasinoTableSeatModel.find({ roundId, status: "open" })
		.session(session)
		.lean<SeatRow[]>();
	for (const seat of seats) {
		// biome-ignore lint/performance/noAwaitInLoops: one session, one write at a time
		await returnCoins(rouletteRef(roundId), seat.userId, seat.coins, session);
	}
	await CasinoTableSeatModel.updateMany(
		{ roundId, status: "open" },
		{ $set: end },
		{ session }
	);
	await NotificationModel.insertMany(
		seats.map((seat) => ({
			category: "casino" as const,
			createdAt: now,
			message,
			payload: { href: "/arcade/roulette/history", round: round.number },
			recipientId: seat.userId,
			title: `Roulette round #${round.number}`,
			type: "roulette.refunded",
		})),
		{ session }
	);
	await openRound(round.table, session, now);
	return true;
}

/** End every open round with bets in it, coins given back; how many ended. */
export async function refundRouletteRounds(
	now: Date,
	message: string
): Promise<number> {
	const open = await CasinoTableRoundModel.find({
		game: ROULETTE,
		seatCount: { $gt: 0 },
		status: "open",
	})
		.select("_id")
		.lean<{ _id: ObjectId }[]>();
	let ended = 0;
	for (const { _id } of open) {
		// biome-ignore lint/performance/noAwaitInLoops: one transaction per round
		if (await withTransaction((s) => refund(_id, now, message, s))) {
			ended += 1;
		}
	}
	invalidateRoulette();
	return ended;
}
