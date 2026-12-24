// Cashing out by hand (#155). The server's clock decides: the multiplier is the
// one at the moment the request came in, and a request at the crash or after it
// is too late. The player's screen is never asked.
import type { CrashCashOutInput } from "@hype/contracts/crash";
import { crashMultiplierAt, crashPayout } from "@hype/contracts/crash-rules";
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	mongoose,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { awardCoins } from "../coinflip/escrow";
import {
	autoReached,
	CRASH,
	crashAtOf,
	crashRef,
	invalidateCrash,
	type RoundRow,
	type SeatRow,
} from "./crash";
import { CasinoError } from "./errors";
import type { ObjectId, Session } from "./types";

const crashed = () =>
	new CasinoError(409, "CRASHED", "Too late. The round crashed first.");

/** What the seat gets at `at`, or null when it is out already. */
function multiplierFor(
	round: RoundRow,
	seat: SeatRow,
	at: number
): number | null {
	if (seat.cashout) {
		return null;
	}
	if (seat.status === "refunded") {
		throw new CasinoError(
			409,
			"ROUND_OVER",
			"This round ended without a result. Your coins are back."
		);
	}
	if (seat.status !== "open") {
		throw crashed();
	}
	const startsAt = round.startsAt?.getTime();
	if (!startsAt || at < startsAt) {
		throw new CasinoError(
			409,
			"NOT_STARTED",
			"The round has not taken off yet."
		);
	}
	if (at >= crashAtOf(round)) {
		if (autoReached(round, seat.auto, at)) {
			// It got out by itself and is paid when the round ends.
			return null;
		}
		throw crashed();
	}
	return Math.min(
		seat.auto ?? Number.POSITIVE_INFINITY,
		crashMultiplierAt(at - startsAt)
	);
}

/** Pays the seat, or does nothing when it is out already. */
async function pay(
	userId: ObjectId,
	input: CrashCashOutInput,
	at: Date,
	session: Session
): Promise<ObjectId | null> {
	const round = await CasinoTableRoundModel.findOne({
		game: CRASH,
		number: input.round,
		table: input.table,
	})
		.session(session)
		.lean<RoundRow>();
	const seat = round
		? await CasinoTableSeatModel.findOne({ roundId: round._id, userId })
				.session(session)
				.lean<SeatRow>()
		: null;
	if (!(round && seat)) {
		throw new CasinoError(409, "NO_BET", "You have no bet in this round.");
	}
	const cashout = multiplierFor(round, seat, at.getTime());
	if (cashout === null) {
		return null;
	}
	const payout = crashPayout(seat.coins, cashout);
	// The end of the round and a refund write the same seat, so only one of them
	// gets it: the others start over and find it closed.
	const out = await CasinoTableSeatModel.updateOne(
		{ _id: seat._id, status: "open" },
		{ $set: { cashout, payout, settledAt: at, status: "settled" } },
		{ session }
	);
	if (out.modifiedCount !== 1) {
		throw crashed();
	}
	await awardCoins(crashRef(round._id), userId, payout, session);
	return round._id;
}

/**
 * Cash the player's bet out of a running round. A second request, from another
 * tab or after a lost answer, changes nothing. `at` is when it came in; a retry
 * of the transaction keeps it.
 */
export async function cashOut(
	userId: string,
	input: CrashCashOutInput,
	at = new Date()
): Promise<void> {
	const id = new mongoose.Types.ObjectId(userId);
	const roundId = await withTransaction((session) =>
		pay(id, input, at, session)
	).finally(invalidateCrash);
	if (roundId) {
		// Tells the other pages (services/live/topic-routes.ts). Not part of the
		// payment: cash-outs at the same moment would wait for each other.
		await CasinoTableRoundModel.updateOne(
			{ _id: roundId, status: "open" },
			{ $inc: { changes: 1 } }
		).catch(() => undefined);
	}
}
