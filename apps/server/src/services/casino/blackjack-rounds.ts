// The rounds of blackjack (#848) as they are stored: the deck is shuffled with
// the round (./table-fair.ts), a step loads the whole round, and `store` writes
// it back and pays every seat when it was the last one.
//
// The deck is in `result`, which no read selects unless it asks for it: here,
// and in the fairness check of a round that is over. Nothing else holds the
// hidden card of the dealer.
import {
	BLACKJACK_INSURANCE_MS,
	BLACKJACK_TURN_MS,
	type BlackjackTable,
	blackjackDecks,
} from "@hype/contracts/blackjack-rules";
import {
	type CasinoRoundPhase,
	type CasinoRoundStatus,
	CasinoTableRoundModel,
	CasinoTableSeatModel,
} from "@hype/db";
import { shuffle } from "@hype/db/lib/fair";
import { withTransaction } from "@hype/db/lib/tx";

import { awardCoins, type GameRef } from "../coinflip/escrow";
import { cached, clearCache } from "../stats/cache";
import {
	type PlayHand,
	type PlaySeat,
	type PlayState,
	type SeatBet,
	seatBets,
	totalOf,
} from "./blackjack-play";
import { nextSequence } from "./common";
import { newFairRecord } from "./table-fair";
import { findOrOpen } from "./table-rounds";
import type { ObjectId, Session } from "./types";

export const BLACKJACK = "blackjack" as const;

export interface RoundRow {
	_id: ObjectId;
	closesAt?: Date | null;
	coins: number;
	createdAt: Date;
	dealer?: string[] | null;
	drawn?: number | null;
	hash: string;
	number: number;
	payout: number;
	phase: CasinoRoundPhase;
	publicSeed: string;
	result?: string;
	seatCount: number;
	serverSeed?: string;
	settledAt?: Date | null;
	status: CasinoRoundStatus;
	step: number;
	table: BlackjackTable;
}

export interface SeatRow {
	_id: ObjectId;
	bets: SeatBet[];
	coins: number;
	hands?: PlayHand[] | null;
	insurance?: number | null;
	number: number;
	/** The dealer's cards, once the round is settled. */
	outcome?: string | null;
	payout: number;
	position: number;
	roundId: ObjectId;
	settledAt?: Date | null;
	status: CasinoRoundStatus;
	table: BlackjackTable;
	userId: ObjectId;
}

export const blackjackRef = (refId: ObjectId): GameRef => ({
	refId,
	refType: "Blackjack",
});

/* -------------------------------- the cache ------------------------------- */

const CACHE = "blackjack:shared:";
/** Every open tab asks for the same table: worked out once in this time. */
const SHARED_MS = 500;

export const sharedTable = <T>(name: string, compute: () => Promise<T>) =>
	cached(`${CACHE}${name}`, SHARED_MS, compute);

/** Call after every write (commit). */
export const invalidateBlackjack = () => clearCache(CACHE);

/** One step of a round: everything in it happens, or nothing does. */
export const step = <T>(run: (session: Session) => Promise<T>): Promise<T> =>
	withTransaction(run).finally(invalidateBlackjack);

/* ------------------------------- the rounds ------------------------------- */

/** Open the next round of `table`: its six decks are shuffled here. */
export async function openRound(
	table: BlackjackTable,
	session: Session,
	now: Date
): Promise<void> {
	const number = await nextSequence("seq:blackjack", session);
	const deck = shuffle(blackjackDecks()).join("");
	await CasinoTableRoundModel.create(
		[
			{
				...newFairRecord(number, deck),
				createdAt: now,
				game: BLACKJACK,
				number,
				phase: "betting",
				step: 0,
				table,
			},
		],
		{ session }
	);
}

export const ensureOpenRound = (table: BlackjackTable): Promise<RoundRow> =>
	findOrOpen(
		async () =>
			await CasinoTableRoundModel.findOne({
				game: BLACKJACK,
				status: "open",
				table,
			}).lean<RoundRow>(),
		(session) => openRound(table, session, new Date()),
		`blackjack round at ${table}`
	);

/* ------------------------------ the round on ------------------------------ */

export interface LoadedRound {
	deck: string;
	round: RoundRow;
	seats: SeatRow[];
}

/** A round with its deck and its seats, in the order they play. */
export async function load(
	filter: Record<string, unknown>,
	session: Session
): Promise<LoadedRound | null> {
	const round = await CasinoTableRoundModel.findOne({
		...filter,
		game: BLACKJACK,
		status: "open",
	})
		.select("+result")
		.session(session)
		.lean<RoundRow>();
	if (!round?.result) {
		return null;
	}
	const seats = await CasinoTableSeatModel.find({ roundId: round._id })
		.sort({ position: 1 })
		.session(session)
		.lean<SeatRow[]>();
	return { deck: round.result, round, seats };
}

export const stateOf = ({ round, seats }: LoadedRound): PlayState => ({
	dealer: round.dealer ?? [],
	drawn: round.drawn ?? 0,
	phase: round.phase === "insurance" ? "insurance" : "playing",
	seats: seats.map(({ hands, insurance }) => ({
		hands: hands ?? [],
		insurance: insurance ?? null,
	})),
});

/** When the round goes on by itself after this step. */
function nextEnd(round: RoundRow, state: PlayState, now: Date): Date {
	if (state.phase === "playing") {
		return new Date(now.getTime() + BLACKJACK_TURN_MS);
	}
	// Everybody answers in the same time: an answer does not start it again.
	return round.phase === "insurance" && round.closesAt
		? round.closesAt
		: new Date(now.getTime() + BLACKJACK_INSURANCE_MS);
}

/**
 * Write one step of a round. When it was the last one, every seat is paid what
 * its hands gave back, in one entry, and the next round opens. False when
 * somebody else moved the round on.
 */
export async function store(
	{ round, seats }: LoadedRound,
	state: PlayState,
	now: Date,
	session: Session
): Promise<boolean> {
	const ended = state.phase === "ended";
	const rows = seats.map((seat, i) => {
		const { hands, insurance } = state.seats[i] as PlaySeat;
		const bets = seatBets({ hands, insurance }, ended ? state.dealer : null);
		return {
			fields: {
				bets,
				coins: totalOf(bets, "coins"),
				hands,
				payout: totalOf(bets, "payout"),
				...(insurance === null ? {} : { insurance }),
			},
			id: seat._id,
			userId: seat.userId,
		};
	});
	const end = {
		outcome: state.dealer.join(""),
		settledAt: now,
		status: "settled" as const,
	};
	// Before anything is paid: whoever does not write this step pays nothing.
	const written = await CasinoTableRoundModel.updateOne(
		{ _id: round._id, status: "open", step: round.step },
		{
			$set: {
				coins: rows.reduce((sum, { fields }) => sum + fields.coins, 0),
				dealer: state.dealer,
				drawn: state.drawn,
				payout: rows.reduce((sum, { fields }) => sum + fields.payout, 0),
				step: round.step + 1,
				...(state.phase === "ended"
					? end
					: { closesAt: nextEnd(round, state, now), phase: state.phase }),
			},
		},
		{ session }
	);
	if (written.modifiedCount !== 1) {
		return false;
	}
	for (const { fields, userId } of rows) {
		if (fields.payout > 0) {
			const ref = blackjackRef(round._id);
			// biome-ignore lint/performance/noAwaitInLoops: one session, one write at a time
			await awardCoins(ref, userId, fields.payout, session);
		}
	}
	await CasinoTableSeatModel.bulkWrite(
		rows.map(({ fields, id }) => ({
			updateOne: {
				filter: { _id: id },
				update: { $set: ended ? { ...fields, ...end } : fields },
			},
		})),
		{ session }
	);
	if (ended) {
		await openRound(round.table, session, now);
	}
	return true;
}
