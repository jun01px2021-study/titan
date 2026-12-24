// Roulette (#848): one shared round per table, played with Lucky Coins. The
// pocket is drawn with the round (./table-fair.ts), the first bet starts the
// clock, and the end pays every winning seat in one transaction. Refunds are
// in roulette-refund.ts, reads in roulette-views.ts.
import type { PlaceRouletteBetsInput } from "@hype/contracts/roulette";
import {
	mergeRouletteBets,
	ROULETTE_BETTING_MS,
	ROULETTE_MAX_PLAYERS,
	ROULETTE_POCKETS,
	type RouletteStake,
	type RouletteTable,
	rouletteLimitError,
	roulettePayout,
	rouletteTotal,
} from "@hype/contracts/roulette-rules";
import {
	type CasinoRoundStatus,
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	mongoose,
} from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";
import { withTransaction } from "@hype/db/lib/tx";

import { awardCoins, type GameRef, stakeCoins } from "../coinflip/escrow";
import { assertNotTradeBanned } from "../core/trade-bans";
import { cached, clearCache } from "../stats/cache";
import { nextSequence } from "./common";
import { CasinoError, isDuplicateKey } from "./errors";
import { newFairRecord } from "./table-fair";
import type { ObjectId, Session } from "./types";

export const ROULETTE = "roulette" as const;

export interface RoundRow {
	_id: ObjectId;
	closesAt?: Date | null;
	coins: number;
	createdAt: Date;
	hash: string;
	number: number;
	outcome?: string | null;
	payout: number;
	publicSeed: string;
	result?: string;
	seatCount: number;
	serverSeed?: string;
	settledAt?: Date | null;
	status: CasinoRoundStatus;
	table: RouletteTable;
}

export interface SeatRow {
	_id: ObjectId;
	bets: { coins: number; payout: number; spot: string }[];
	coins: number;
	number: number;
	outcome?: string | null;
	payout: number;
	roundId: ObjectId;
	settledAt?: Date | null;
	status: CasinoRoundStatus;
	table: RouletteTable;
	userId: ObjectId;
}

export const rouletteRef = (refId: ObjectId): GameRef => ({
	refId,
	refType: "Roulette",
});

/* -------------------------------- the cache ------------------------------- */

const CACHE = "roulette:shared:";
/** Every open tab asks for the same table: worked out once in this time. */
const SHARED_MS = 1500;

export const sharedTable = <T>(name: string, compute: () => Promise<T>) =>
	cached(`${CACHE}${name}`, SHARED_MS, compute);

/** Call after every write (commit). */
export const invalidateRoulette = () => clearCache(CACHE);

/* -------------------------------- the rounds ------------------------------- */

/** Open the next round of `table`: its pocket is drawn here. */
export async function openRound(
	table: RouletteTable,
	session: Session,
	now: Date
): Promise<void> {
	const number = await nextSequence("seq:roulette", session);
	const pocket = randomInt(0, ROULETTE_POCKETS);
	await CasinoTableRoundModel.create(
		[
			{
				...newFairRecord(number, String(pocket)),
				createdAt: now,
				game: ROULETTE,
				number,
				table,
			},
		],
		{ session }
	);
}

const findOpenRound = (table: RouletteTable) =>
	CasinoTableRoundModel.findOne({
		game: ROULETTE,
		status: "open",
		table,
	}).lean<RoundRow>();

/** Tries at a first round, when others open one at the same moment. */
const OPEN_TRIES = 4;

/** The open round of a table, made when there is none (one by unique index). */
export async function ensureOpenRound(table: RouletteTable): Promise<RoundRow> {
	for (let i = 0; i < OPEN_TRIES; i += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: each try reads what the last one made
		const open = await findOpenRound(table);
		if (open) {
			return open;
		}
		try {
			await withTransaction((session) => openRound(table, session, new Date()));
		} catch (error) {
			if (!isDuplicateKey(error)) {
				throw error;
			}
		}
	}
	const open = await findOpenRound(table);
	if (!open) {
		throw new Error(`Could not open a roulette round at ${table}`);
	}
	return open;
}

/* --------------------------------- betting -------------------------------- */

const CLOSED = "Betting on this round is over. Your coins were not taken.";

function assertBoard(table: RouletteTable, bets: readonly RouletteStake[]) {
	const problem = rouletteLimitError(table, bets);
	if (problem) {
		throw new CasinoError(400, "BET_LIMIT", problem);
	}
}

/** The coins of the bets are taken and the bets stand, or nothing happens. */
async function bet(
	userId: ObjectId,
	input: PlaceRouletteBetsInput,
	session: Session
): Promise<void> {
	const { table } = input;
	const now = new Date();
	await assertNotTradeBanned({ userId }, [], now, session);
	const round = await CasinoTableRoundModel.findOne({
		game: ROULETTE,
		number: input.round,
		status: "open",
		table,
	})
		.session(session)
		.lean<RoundRow>();
	if (!round || (round.closesAt && round.closesAt <= now)) {
		throw new CasinoError(409, "CLOSED", CLOSED);
	}
	const bets = mergeRouletteBets(input.bets);
	const coins = rouletteTotal(bets);
	// The debit writes the player's own row, so two requests of one player run
	// one after the other, and the second one sees the seat of the first.
	await stakeCoins(rouletteRef(round._id), userId, coins, session);
	const seatKey = { roundId: round._id, userId };
	const seat = await CasinoTableSeatModel.findOne(seatKey)
		.session(session)
		.lean<SeatRow>();
	if (!seat && round.seatCount >= ROULETTE_MAX_PLAYERS) {
		throw new CasinoError(
			409,
			"TABLE_FULL",
			"This round is full. Bet on the next one."
		);
	}
	const board = mergeRouletteBets([...(seat?.bets ?? []), ...bets]);
	assertBoard(table, board);
	await CasinoTableSeatModel.updateOne(
		seatKey,
		{
			$set: {
				bets: board.map((b) => ({ ...b, payout: 0 })),
				coins: rouletteTotal(board),
			},
			$setOnInsert: {
				createdAt: now,
				game: ROULETTE,
				number: round.number,
				table,
			},
		},
		{ session, upsert: true }
	);
	const taken = await CasinoTableRoundModel.updateOne(
		{ _id: round._id, status: "open" },
		{
			$inc: { coins, seatCount: seat ? 0 : 1 },
			$set: {
				closesAt:
					round.closesAt ?? new Date(now.getTime() + ROULETTE_BETTING_MS),
			},
		},
		{ session }
	);
	if (taken.modifiedCount !== 1) {
		throw new CasinoError(409, "CLOSED", CLOSED);
	}
}

/** Put bets on the board of the round the player was shown. */
export async function placeBets(
	userId: string,
	input: PlaceRouletteBetsInput
): Promise<void> {
	assertBoard(input.table, mergeRouletteBets(input.bets));
	const id = new mongoose.Types.ObjectId(userId);
	await withTransaction((session) => bet(id, input, session)).finally(
		invalidateRoulette
	);
}

/* --------------------------------- the end -------------------------------- */

export interface SettledRound {
	number: number;
	payout: number;
	pocket: number;
	seats: number;
}

const settledSeat = (seat: SeatRow, pocket: number) => {
	const bets = seat.bets.map(({ coins, spot }) => ({
		coins,
		payout: roulettePayout(spot, coins, pocket),
		spot,
	}));
	return {
		bets,
		id: seat._id,
		payout: bets.reduce((sum, b) => sum + b.payout, 0),
		userId: seat.userId,
	};
};

async function settle(
	roundId: ObjectId,
	now: Date,
	session: Session
): Promise<SettledRound | null> {
	const round = await CasinoTableRoundModel.findOne({
		_id: roundId,
		closesAt: { $lte: now },
		status: "open",
	})
		.select("+result")
		.session(session)
		.lean<RoundRow>();
	if (!round) {
		return null;
	}
	const pocket = Number(round.result);
	const rows = await CasinoTableSeatModel.find({ roundId, status: "open" })
		.session(session)
		.lean<SeatRow[]>();
	const seats = rows.map((row) => settledSeat(row, pocket));
	const payout = seats.reduce((sum, seat) => sum + seat.payout, 0);
	const end = {
		outcome: String(pocket),
		settledAt: now,
		status: "settled" as const,
	};
	// Before anything is paid: whoever does not close the round pays nothing.
	const closed = await CasinoTableRoundModel.updateOne(
		{ _id: roundId, status: "open" },
		{ $set: { ...end, payout } },
		{ session }
	);
	if (closed.modifiedCount !== 1) {
		return null;
	}
	for (const seat of seats) {
		if (seat.payout > 0) {
			// biome-ignore lint/performance/noAwaitInLoops: one session, one write at a time
			await awardCoins(rouletteRef(roundId), seat.userId, seat.payout, session);
		}
	}
	if (seats.length > 0) {
		await CasinoTableSeatModel.bulkWrite(
			seats.map((seat) => ({
				updateOne: {
					filter: { _id: seat.id },
					update: { $set: { ...end, bets: seat.bets, payout: seat.payout } },
				},
			})),
			{ session }
		);
	}
	await openRound(round.table, session, now);
	return { number: round.number, payout, pocket, seats: seats.length };
}

/**
 * Spin a round whose betting time is over: pay the winners once and open the
 * next round. Null when it is not due or somebody else ended it.
 */
export const settleRound = (
	roundId: ObjectId,
	now = new Date()
): Promise<SettledRound | null> =>
	withTransaction((session) => settle(roundId, now, session)).finally(
		invalidateRoulette
	);

/** The open round of a table, after a due one was spun. */
export async function currentRound(table: RouletteTable): Promise<RoundRow> {
	const open = await ensureOpenRound(table);
	if (!open.closesAt || open.closesAt > new Date()) {
		return open;
	}
	await settleRound(open._id);
	return ensureOpenRound(table);
}

export interface DueRounds {
	/** Rounds that could not be spun; the next run tries them again. */
	failed: string[];
	settled: number;
}

/** Job body: spin every round whose betting time is over. */
export async function settleDueRounds(now = new Date()): Promise<DueRounds> {
	const due = await CasinoTableRoundModel.find({
		closesAt: { $lte: now },
		game: ROULETTE,
		status: "open",
	})
		.select("_id")
		.lean<{ _id: ObjectId }[]>();
	const result: DueRounds = { failed: [], settled: 0 };
	for (const { _id } of due) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction per round
			if (await settleRound(_id, now)) {
				result.settled += 1;
			}
		} catch (error) {
			result.failed.push(`${_id}: ${String(error)}`);
		}
	}
	return result;
}
