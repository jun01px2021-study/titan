// Blackjack (#848): one shared round per table against the dealer, played with
// Lucky Coins. The first bet starts the clock, and every step after it (the
// deal, a move, a missed turn, the end) is one transaction that reads the whole
// round, plays one step of ./blackjack-play.ts and writes it back with
// ./blackjack-rounds.ts. The step that ends the round pays every seat. Refunds
// are in blackjack-refund.ts, reads in blackjack-views.ts.
import type {
	BlackjackMoveInput,
	PlaceBlackjackBetInput,
} from "@hype/contracts/blackjack";
import {
	BLACKJACK_BETTING_MS,
	BLACKJACK_LIMITS,
	BLACKJACK_SEATS,
	type BlackjackPlay,
	type BlackjackTable,
	blackjackLimitError,
	insuranceCost,
	playCost,
} from "@hype/contracts/blackjack-rules";
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	mongoose,
} from "@hype/db";

import { stakeCoins } from "../coinflip/escrow";
import { assertNotTradeBanned } from "../core/trade-bans";
import {
	answerInsurance,
	asksInsurance,
	deal,
	missTurn,
	type PlayState,
	playMove,
	turnOf,
} from "./blackjack-play";
import {
	BLACKJACK,
	blackjackRef,
	ensureOpenRound,
	type LoadedRound,
	load,
	type RoundRow,
	type SeatRow,
	stateOf,
	step,
	store,
} from "./blackjack-rounds";
import { CasinoError } from "./errors";
import { type DueRun, runDueRounds } from "./table-rounds";
import type { ObjectId, Session } from "./types";

/* --------------------------------- betting -------------------------------- */

const closed = () =>
	new CasinoError(
		409,
		"CLOSED",
		"Betting on this round is over. Your coins were not taken."
	);

function assertLimit(table: BlackjackTable, coins: number) {
	const problem = blackjackLimitError(table, coins);
	if (problem) {
		throw new CasinoError(400, "BET_LIMIT", problem);
	}
}

/** The coins are taken and the bet stands, or nothing happens. */
async function bet(
	userId: ObjectId,
	{ coins, round: number, table }: PlaceBlackjackBetInput,
	session: Session
): Promise<void> {
	const now = new Date();
	await assertNotTradeBanned({ userId }, [], now, session);
	const round = await CasinoTableRoundModel.findOne({
		game: BLACKJACK,
		number,
		phase: "betting",
		status: "open",
		table,
	})
		.session(session)
		.lean<RoundRow>();
	if (!round || (round.closesAt && round.closesAt <= now)) {
		throw closed();
	}
	// The debit writes the player's own row, so two requests of one player run
	// one after the other, and the second one sees the seat of the first.
	await stakeCoins(blackjackRef(round._id), userId, coins, session);
	const seatKey = { roundId: round._id, userId };
	const seat = await CasinoTableSeatModel.findOne(seatKey)
		.session(session)
		.lean<SeatRow>();
	if (!seat && round.seatCount >= BLACKJACK_SEATS) {
		throw new CasinoError(
			409,
			"TABLE_FULL",
			"Every seat is taken. Bet on the next round."
		);
	}
	const total = (seat?.coins ?? 0) + coins;
	assertLimit(table, total);
	await CasinoTableSeatModel.updateOne(
		seatKey,
		{
			$set: {
				bets: [{ coins: total, payout: 0, spot: "hand" }],
				coins: total,
			},
			$setOnInsert: {
				createdAt: now,
				game: BLACKJACK,
				number,
				position: round.seatCount,
				table,
			},
		},
		{ session, upsert: true }
	);
	// Two players who sit down at the same moment both write this row, so one
	// of them starts again and gets the next seat.
	const taken = await CasinoTableRoundModel.updateOne(
		{ _id: round._id, phase: "betting", status: "open" },
		{
			$inc: { coins, seatCount: seat ? 0 : 1 },
			$set: {
				closesAt:
					round.closesAt ?? new Date(now.getTime() + BLACKJACK_BETTING_MS),
			},
		},
		{ session }
	);
	if (taken.modifiedCount !== 1) {
		throw closed();
	}
}

/** Bet on the round the player was shown; betting again adds to the bet. */
export async function placeBet(
	userId: string,
	input: PlaceBlackjackBetInput
): Promise<void> {
	// A small amount can still top up a bet; the whole bet is checked with it.
	assertLimit(
		input.table,
		Math.max(input.coins, BLACKJACK_LIMITS[input.table].min)
	);
	const id = new mongoose.Types.ObjectId(userId);
	await step((session) => bet(id, input, session));
}

/* ---------------------------------- moves --------------------------------- */

const turnOver = () =>
	new CasinoError(409, "TURN_OVER", "That turn is over. Nothing was changed.");

interface Player {
	/** Take coins for a move; throws when the balance is short. */
	pay: (coins: number) => Promise<void>;
	position: number;
}

/** The answer of one seat to the insurance question. */
async function insure(
	loaded: LoadedRound,
	{ pay, position }: Player,
	wanted: boolean
): Promise<PlayState> {
	const state = stateOf(loaded);
	const seat = state.seats[position];
	if (!(state.phase === "insurance" && seat && asksInsurance(seat))) {
		throw turnOver();
	}
	const coins = wanted ? insuranceCost(seat.hands[0]?.coins ?? 0) : 0;
	await pay(coins);
	return answerInsurance(state, position, coins, loaded.deck);
}

/** One move of the seat whose turn it is. */
async function play(
	loaded: LoadedRound,
	{ pay, position }: Player,
	move: BlackjackPlay,
	shown: number
): Promise<PlayState> {
	const state = stateOf(loaded);
	const turn = turnOf(state.seats);
	const hand = turn ? state.seats[turn.position]?.hands[turn.hand] : undefined;
	const due = state.phase === "playing" && loaded.round.step === shown;
	if (!(hand && due && turn?.position === position)) {
		throw turnOver();
	}
	const next = playMove(state, move, loaded.deck);
	if (!next) {
		throw new CasinoError(
			400,
			"MOVE_NOT_ALLOWED",
			"You cannot do that with this hand."
		);
	}
	await pay(playCost(move, hand));
	return next;
}

async function moveOnce(
	userId: ObjectId,
	input: BlackjackMoveInput,
	session: Session
): Promise<void> {
	const now = new Date();
	const loaded = await load(
		{
			closesAt: { $gt: now },
			number: input.round,
			phase: { $ne: "betting" },
			table: input.table,
		},
		session
	);
	const position =
		loaded?.seats.findIndex((seat) => seat.userId.equals(userId)) ?? -1;
	if (!loaded || position < 0) {
		throw turnOver();
	}
	const player: Player = {
		pay: async (coins) => {
			if (coins > 0) {
				await assertNotTradeBanned({ userId }, [], now, session);
				await stakeCoins(
					blackjackRef(loaded.round._id),
					userId,
					coins,
					session
				);
			}
		},
		position,
	};
	const { move } = input;
	const next =
		move === "insurance" || move === "no-insurance"
			? await insure(loaded, player, move === "insurance")
			: await play(loaded, player, move, input.step);
	if (!(await store(loaded, next, now, session))) {
		throw turnOver();
	}
}

/** Hit, stand, double, split or answer the insurance question. */
export async function makeMove(
	userId: string,
	input: BlackjackMoveInput
): Promise<void> {
	const id = new mongoose.Types.ObjectId(userId);
	await step((session) => moveOnce(id, input, session));
}

/* ------------------------------- time is up ------------------------------- */

async function goOn(
	roundId: ObjectId,
	now: Date,
	session: Session
): Promise<boolean> {
	const loaded = await load({ _id: roundId, closesAt: { $lte: now } }, session);
	if (!loaded) {
		return false;
	}
	const next =
		loaded.round.phase === "betting"
			? deal(
					loaded.deck,
					loaded.seats.map((seat) => seat.coins)
				)
			: missTurn(stateOf(loaded), loaded.deck);
	return await store(loaded, next, now, session);
}

/**
 * Move a round on whose time is up: deal after betting, stand for the player
 * who missed the turn. False when it is not due or somebody else did it.
 */
export const playRound = (
	roundId: ObjectId,
	now = new Date()
): Promise<boolean> => step((session) => goOn(roundId, now, session));

/** The open round of a table, after a due step was made. */
export async function currentRound(table: BlackjackTable): Promise<RoundRow> {
	const open = await ensureOpenRound(table);
	if (!open.closesAt || open.closesAt > new Date()) {
		return open;
	}
	await playRound(open._id);
	return ensureOpenRound(table);
}

/** Job body: move on every round whose time is up. */
export const playDueRounds = (now = new Date()): Promise<DueRun> =>
	runDueRounds(BLACKJACK, now, (roundId) => playRound(roundId, now));
