// The bingo draw (#220). It runs on the server and needs no timer of its own:
// `startsAt` and the stored order of the numbers say which numbers are out at
// any moment, so a restart loses nothing. The round goes on at its `closesAt`:
//
//   last call (a minute before)  the line in the game chat
//   the start                    the draw runs; without players it moves on
//   the first full card          the prizes are paid and the next draw opens
//
// Each step is one transaction that first moves the round and then does the
// rest, so it happens once, whatever runs twice or stops in the middle.
import {
	BINGO_BALL_MS,
	BINGO_HOUSE_PLAYERS,
	type BingoPot,
	type BingoResult,
	bingoPot,
	bingoResult,
	bingoShares,
	nextBingoStart,
} from "@hype/contracts/bingo-rules";
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	NotificationModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { awardCoins } from "../coinflip/escrow";
import {
	BINGO,
	BINGO_STEPS,
	BINGO_TABLE,
	type BingoRoundRow,
	type BingoSeatRow,
	bingoRef,
	ensureBingoRound,
	invalidateBingo,
	openBingoRound,
	saleUntil,
} from "./bingo";
import { sayLastCall, sayWinners, winnersLine } from "./bingo-chat";
import { orderOf } from "./bingo-fair";
import { userSummaries } from "./common";
import { runDueRounds } from "./table-rounds";
import type { ObjectId, Session } from "./types";

/** A draw that begins later than this starts from its first number then. */
const LATE_MS = 60_000;

export type BingoMove = "called" | "ended" | "moved" | "started";

type DueRound = BingoRoundRow & { result: string };

/** Cards in the order players came in: the first ones get an odd coin. */
const seatsOf = async (
	roundId: ObjectId,
	session?: Session
): Promise<BingoSeatRow[]> =>
	await CasinoTableSeatModel.find({ roundId })
		.sort({ _id: 1 })
		.session(session ?? null)
		.lean<BingoSeatRow[]>();

/** The seats of a draw, and who wins it when all its numbers are out. */
export async function bingoOutcome(
	round: Pick<BingoRoundRow, "_id" | "result">,
	session?: Session
) {
	const seats = await seatsOf(round._id, session);
	const result = bingoResult(
		seats.map((seat) => (seat.bingo ?? []).map(({ cells }) => cells)),
		orderOf(round.result ?? "")
	);
	return { result, seats };
}

/** Move the round one step; false when somebody else did. */
async function step(
	round: DueRound,
	change: Partial<
		Pick<BingoRoundRow, "closesAt" | "phase" | "startsAt" | "step">
	>,
	session: Session
): Promise<boolean> {
	const moved = await CasinoTableRoundModel.updateOne(
		{ _id: round._id, status: "open", step: round.step },
		{ $set: change },
		{ session }
	);
	return moved.modifiedCount === 1;
}

async function lastCall(
	round: DueRound,
	session: Session
): Promise<BingoMove | null> {
	const next = { closesAt: round.startsAt, step: BINGO_STEPS.start };
	if (!(await step(round, next, session))) {
		return null;
	}
	if (round.seatCount >= BINGO_HOUSE_PLAYERS) {
		const pot = bingoPot(round.coins, round.seatCount);
		await sayLastCall(round.seatCount, pot, session);
	}
	return "called";
}

async function start(
	round: DueRound,
	now: Date,
	session: Session
): Promise<BingoMove | null> {
	const { result } = await bingoOutcome(round, session);
	if (!result) {
		// Nobody has a card: the same numbers wait for the next half hour.
		const moved = await step(round, saleUntil(nextBingoStart(now)), session);
		return moved ? "moved" : null;
	}
	const late = now.getTime() - round.startsAt.getTime() > LATE_MS;
	const startsAt = late ? now : round.startsAt;
	const started = await step(
		round,
		{
			closesAt: new Date(startsAt.getTime() + result.fullBall * BINGO_BALL_MS),
			phase: "playing",
			startsAt,
			step: BINGO_STEPS.draw,
		},
		session
	);
	return started ? "started" : null;
}

/** What each seat gets, by its place in the list. */
function payouts(seats: number, result: BingoResult, pot: BingoPot): number[] {
	const paid = Array.from({ length: seats }, () => 0);
	const add = (winners: readonly number[], coins: number) => {
		const shares = bingoShares(coins, winners.length);
		winners.forEach((seat, index) => {
			paid[seat] = (paid[seat] ?? 0) + (shares[index] ?? 0);
		});
	};
	add(result.lineWinners, pot.line);
	add(result.fullWinners, pot.full);
	return paid;
}

const wonText = (line: boolean, full: boolean) => {
	if (line && full) {
		return "the first full line and the first full card";
	}
	return full ? "the first full card" : "the first full line";
};

async function tellWinners(
	round: DueRound,
	winners: { full: boolean; line: boolean; payout: number; userId: ObjectId }[],
	now: Date,
	session: Session
): Promise<void> {
	await NotificationModel.insertMany(
		winners.map(({ full, line, payout, userId }) => ({
			category: "casino" as const,
			createdAt: now,
			message: `You had ${wonText(line, full)} and won ${payout.toLocaleString("en-US")} Lucky Coin${payout === 1 ? "" : "s"}.`,
			payload: { href: "/arcade/bingo/history", round: round.number },
			recipientId: userId,
			title: `Bingo draw #${round.number}`,
			type: "bingo.won",
		})),
		{ session }
	);
}

async function end(
	round: DueRound,
	now: Date,
	session: Session
): Promise<BingoMove | null> {
	const { result, seats } = await bingoOutcome(round, session);
	if (!result) {
		throw new Error(`Bingo draw ${round.number} runs without a card`);
	}
	const pot = bingoPot(round.coins, round.seatCount);
	const closing = {
		settledAt: now,
		status: "settled" as const,
	};
	// Before anything is paid: whoever does not close the round pays nothing.
	const closed = await CasinoTableRoundModel.updateOne(
		{ _id: round._id, status: "open", step: BINGO_STEPS.draw },
		{
			$set: {
				...closing,
				bingo: {
					full: pot.full,
					fullBall: result.fullBall,
					house: pot.house,
					line: pot.line,
					lineBall: result.lineBall,
				},
				outcome: round.result,
				payout: pot.total,
			},
		},
		{ session }
	);
	if (closed.modifiedCount !== 1) {
		return null;
	}
	const paid = payouts(seats.length, result, pot);
	const ends = seats.map((seat, index) => ({
		full: result.fullWinners.includes(index),
		id: seat._id,
		line: result.lineWinners.includes(index),
		payout: paid[index] ?? 0,
		userId: seat.userId,
	}));
	const winners = ends.filter((seat) => seat.payout > 0);
	for (const { payout, userId } of winners) {
		// biome-ignore lint/performance/noAwaitInLoops: one session, one write at a time
		await awardCoins(bingoRef(round._id), userId, payout, session);
	}
	await CasinoTableSeatModel.bulkWrite(
		ends.map(({ full, id, line, payout }) => ({
			updateOne: {
				filter: { _id: id },
				update: {
					$set: {
						...closing,
						outcome: [line ? "line" : "", full ? "full" : ""]
							.filter(Boolean)
							.join(","),
						payout,
					},
				},
			},
		})),
		{ session }
	);
	if (winners.length > 0) {
		await tellWinners(round, winners, now, session);
	}
	if (round.seatCount >= BINGO_HOUSE_PLAYERS) {
		// A first with no coin left to share is named too.
		const firsts = ends.filter((seat) => seat.full || seat.line);
		const users = await userSummaries(firsts.map(({ userId }) => userId));
		const players = (prize: "full" | "line") =>
			ends
				.filter((seat) => seat[prize])
				.map(({ userId }) => {
					const user = users.get(String(userId));
					return { name: user?.name ?? "", steamId: user?.steamId ?? "" };
				});
		await sayWinners(
			winnersLine(players("full"), players("line"), pot),
			session
		);
	}
	await openBingoRound(BINGO_TABLE, session, now);
	return "ended";
}

async function goOn(
	roundId: ObjectId,
	now: Date,
	session: Session
): Promise<BingoMove | null> {
	const round = await CasinoTableRoundModel.findOne({
		_id: roundId,
		closesAt: { $lte: now },
		status: "open",
	})
		.select("+result")
		.session(session)
		.lean<DueRound>();
	if (!round) {
		return null;
	}
	if (round.step === BINGO_STEPS.draw) {
		return end(round, now, session);
	}
	// After a long stop the last call is over too: the draw starts at once.
	return round.startsAt > now
		? lastCall(round, session)
		: start(round, now, session);
}

/** The next step of a draw whose time has come; null when it is not due. */
export const advanceBingo = (
	roundId: ObjectId,
	now = new Date()
): Promise<BingoMove | null> =>
	withTransaction((session) => goOn(roundId, now, session)).finally(
		invalidateBingo
	);

/** The open draw, after every step that was due. */
export async function currentBingoRound(): Promise<BingoRoundRow> {
	const round = await ensureBingoRound();
	if (round.closesAt > new Date()) {
		return round;
	}
	await advanceBingo(round._id);
	return ensureBingoRound();
}

export interface DueBingo {
	/** Draws that could not go on; the next run tries them again. */
	failed: string[];
	moved: number;
}

/** Job body: the next step of the draw when its time has come. */
export const runDueBingo = (now = new Date()): Promise<DueBingo> =>
	runDueRounds(BINGO, now, (roundId) => advanceBingo(roundId, now));
