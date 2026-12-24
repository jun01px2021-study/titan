// Poker (#848), No Limit Texas Hold'em between players, with Lucky Coins. The
// deal, a move and a missed turn are one transaction each: it reads the whole
// hand, plays one step of the rules (@hype/contracts/poker-rules) and writes it
// back with ./poker-rounds.ts. The chairs are in poker-chairs.ts, the refund in
// poker-refund.ts, the reads in poker-views.ts.
import type { PokerMoveInput } from "@hype/contracts/poker";
import {
	missTurn,
	nextPlaces,
	POKER_LIMITS,
	type PokerTable,
	playMove,
	startHand,
} from "@hype/contracts/poker-rules";
import {
	CasinoTableSeatModel,
	CasinoTableStackModel,
	mongoose,
} from "@hype/db";

import { CasinoError } from "./errors";
import { endBreaks } from "./poker-chairs";
import { holeAt } from "./poker-fair";
import {
	type At,
	ensureOpenRound,
	handOf,
	type LoadedHand,
	load,
	placesOf,
	type RoundRow,
	type SeatRow,
	store,
} from "./poker-rounds";
import { isReady, POKER, step, touchTable } from "./poker-stacks";
import { type DueRun, runDueRounds } from "./table-rounds";
import type { ObjectId, Session } from "./types";

/* ---------------------------------- moves --------------------------------- */

const turnOver = () =>
	new CasinoError(409, "TURN_OVER", "That turn is over. Nothing was changed.");

async function moveOnce(
	userId: ObjectId,
	input: PokerMoveInput,
	session: Session
): Promise<void> {
	const now = new Date();
	const loaded = await load(
		{
			closesAt: { $gt: now },
			number: input.round,
			phase: "playing",
			table: input.table,
		},
		session
	);
	const places = loaded && placesOf(loaded.round);
	const seat = loaded?.seats.find((row) => row.userId.equals(userId));
	if (!(loaded && places && seat)) {
		throw turnOver();
	}
	const hand = handOf(loaded);
	const place = seat.position;
	if (hand.turn !== place || loaded.round.step !== input.step) {
		throw turnOver();
	}
	const next = playMove(hand, input.move, input.to);
	if (!next) {
		throw new CasinoError(
			400,
			"MOVE_NOT_ALLOWED",
			"You cannot do that now. Nothing was changed."
		);
	}
	const at = { now, session };
	if (!(await store(loaded, places, next, at, { missed: false, place }))) {
		throw turnOver();
	}
}

/** Fold, check, call or raise, on the turn the player was shown. */
export async function makeMove(
	userId: string,
	input: PokerMoveInput
): Promise<void> {
	const id = new mongoose.Types.ObjectId(userId);
	await step((session) => moveOnce(id, input, session));
}

/* ------------------------------- time is up ------------------------------- */

/** Two cards to everybody who is ready, and the blinds. */
async function deal(loaded: LoadedHand, at: At): Promise<boolean> {
	const { deck, round, stacks } = loaded;
	const { now, session } = at;
	const ready = stacks.filter(isReady);
	if (ready.length < 2) {
		// Stops the clock until a second player is ready.
		await touchTable(round.table, now, session);
		return false;
	}
	// Whoever misses this hand pays a big blind for the first one they are back.
	const out = stacks.filter((stack) => stack.outSince);
	if (out.length > 0) {
		await CasinoTableStackModel.updateMany(
			{ _id: { $in: out.map((stack) => stack._id) } },
			{ $set: { owes: true } },
			{ session }
		);
	}
	const places = nextPlaces(
		ready.map((stack) => stack.position),
		placesOf(round)
	);
	const hand = startHand(
		ready.map(({ coins, owes, position }) => ({
			owes,
			place: position,
			stack: coins,
		})),
		places,
		POKER_LIMITS[round.table]
	);
	const userAt = new Map(ready.map((stack) => [stack.position, stack.userId]));
	const seats = hand.seats.map(({ place }, i): SeatRow => {
		const userId = userAt.get(place);
		if (!userId) {
			throw new Error(`Poker hand #${round.number}: nobody at ${place}`);
		}
		return {
			_id: new mongoose.Types.ObjectId(),
			// The blinds are written with the first step, like every other bet.
			coins: 0,
			hole: holeAt(i, hand.seats.length).map((index) => deck[index] ?? ""),
			number: round.number,
			payout: 0,
			poker: { acted: false, bet: 0, folded: false },
			position: place,
			roundId: round._id,
			status: "open",
			table: round.table,
			userId,
		};
	});
	await CasinoTableSeatModel.insertMany(
		seats.map((seat) => ({ ...seat, createdAt: now, game: POKER })),
		{ session }
	);
	if (!(await store({ ...loaded, seats }, places, hand, at))) {
		// Takes the seats back too.
		throw new Error(`Poker hand #${round.number} moved while it was dealt`);
	}
	return true;
}

async function goOn(
	roundId: ObjectId,
	now: Date,
	session: Session
): Promise<boolean> {
	const loaded = await load({ _id: roundId, closesAt: { $lte: now } }, session);
	if (!loaded) {
		return false;
	}
	const at = { now, session };
	if (loaded.round.phase !== "playing") {
		return deal(loaded, at);
	}
	const hand = handOf(loaded);
	const places = placesOf(loaded.round);
	if (!places || hand.turn === null) {
		throw new Error(`Poker hand #${loaded.round.number} waits for nobody`);
	}
	return store(loaded, places, missTurn(hand), at, {
		missed: true,
		place: hand.turn,
	});
}

/**
 * Move a hand on whose time is up: deal it, or check or fold for the player who
 * missed the turn. False when it is not due, when somebody else did it, or when
 * fewer than two players are ready.
 */
export const playRound = (
	roundId: ObjectId,
	now = new Date()
): Promise<boolean> => step((session) => goOn(roundId, now, session));

/** The open hand of a table, after a due step was made. */
export async function currentRound(table: PokerTable): Promise<RoundRow> {
	const open = await ensureOpenRound(table);
	if (!open.closesAt || open.closesAt > new Date()) {
		return open;
	}
	await playRound(open._id);
	return ensureOpenRound(table);
}

/** Job body: move on every hand whose time is up, and end the long breaks. */
export async function playDueRounds(now = new Date()): Promise<DueRun> {
	const result = await runDueRounds(POKER, now, (id) => playRound(id, now));
	const failed = await endBreaks(now);
	return { ...result, failed: [...result.failed, ...failed] };
}
