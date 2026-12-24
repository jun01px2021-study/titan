// The chairs of the poker tables (#848): sitting down, topping up, sitting out,
// leaving, and the end of a long break. Each is one transaction that moves the
// coins and writes the open round (./poker-stacks.ts), or changes nothing at
// all. The hand itself is played in ./poker.ts.
import type {
	PokerLeaveInput,
	PokerSitInput,
	PokerSitOutInput,
	PokerTopUpInput,
} from "@hype/contracts/poker";
import {
	buyInError,
	foldSeat,
	POKER_BREAK_MS,
	type PokerTable,
} from "@hype/contracts/poker-rules";
import { CasinoTableStackModel, mongoose } from "@hype/db";

import { stakeCoins } from "../coinflip/escrow";
import { sharesAddress } from "../core/shared-address";
import { assertNotTradeBanned } from "../core/trade-bans";
import { CasinoError, isDuplicateKey } from "./errors";
import {
	ensureOpenRound,
	handOf,
	type LoadedHand,
	load,
	placesOf,
	type SeatRow,
	store,
} from "./poker-rounds";
import {
	giveChairAway,
	POKER,
	pokerRef,
	type StackRow,
	standUp,
	step,
	touchTable,
} from "./poker-stacks";
import type { ObjectId, Session } from "./types";

const idOf = (userId: string) => new mongoose.Types.ObjectId(userId);

const chairTaken = () =>
	new CasinoError(
		409,
		"CHAIR_TAKEN",
		"Somebody has this chair. Your coins were not taken."
	);

const notSeated = () =>
	new CasinoError(409, "NOT_SEATED", "You do not sit at this table.");

function assertBuyIn(table: PokerTable, stack: number) {
	const problem = buyInError(table, stack);
	if (problem) {
		throw new CasinoError(400, "BUY_IN", problem);
	}
}

/** The table as it is now. There is always an open round: one opens the next. */
async function loadTable(
	table: PokerTable,
	session: Session
): Promise<LoadedHand> {
	const loaded = await load({ table }, session);
	if (!loaded) {
		throw new Error(`No open poker hand at ${table}`);
	}
	return loaded;
}

/** The seat of a player in the hand that runs, folded or not. */
const seatIn = ({ seats }: LoadedHand, userId: ObjectId): SeatRow | undefined =>
	seats.find((seat) => seat.userId.equals(userId));

const hasCards = (seat: SeatRow | undefined): boolean =>
	Boolean(seat && !seat.poker?.folded);

/** The caller at a table, unless they are on the way out already. */
async function ownStack(
	userId: ObjectId,
	table: PokerTable,
	session: Session
): Promise<StackRow> {
	const stack = await CasinoTableStackModel.findOne({
		game: POKER,
		leaving: false,
		table,
		userId,
	})
		.session(session)
		.lean<StackRow>();
	if (!stack) {
		throw notSeated();
	}
	return stack;
}

/* ------------------------------ sitting down ------------------------------ */

function assertFree(loaded: LoadedHand, userId: ObjectId, place: number) {
	const { seats, stacks } = loaded;
	if (stacks.some((stack) => stack.userId.equals(userId))) {
		throw new CasinoError(
			409,
			"ALREADY_SEATED",
			"You already sit at this table."
		);
	}
	if (seatIn(loaded, userId)) {
		throw new CasinoError(
			409,
			"IN_HAND",
			"You just left. You can sit down again when this hand is over."
		);
	}
	// The chair of somebody who left is free when their last hand is over.
	if ([...stacks, ...seats].some(({ position }) => position === place)) {
		throw chairTaken();
	}
}

async function takeChair(
	userId: ObjectId,
	{ coins, place, table }: PokerSitInput,
	session: Session
): Promise<void> {
	const now = new Date();
	await assertNotTradeBanned({ userId }, [], now, session);
	const stackId = new mongoose.Types.ObjectId();
	// The debit writes the player's own row, so two requests of one player run
	// one after the other, and the second one sees the chair of the first.
	await stakeCoins(pokerRef(stackId), userId, coins, session);
	const loaded = await loadTable(table, session);
	assertFree(loaded, userId, place);
	const others = loaded.stacks.map((stack) => stack.userId);
	if (await sharesAddress(userId, others, now, session)) {
		// Never say who it is.
		throw new CasinoError(
			409,
			"SAME_CONNECTION",
			"Two accounts that use one internet connection cannot play at the same table. Please pick another table."
		);
	}
	await CasinoTableStackModel.create(
		[
			{
				_id: stackId,
				coins,
				createdAt: now,
				game: POKER,
				// Free only at a table that has not dealt a hand yet.
				owes: Boolean(loaded.round.hand),
				position: place,
				table,
				userId,
			},
		],
		{ session }
	);
	await touchTable(table, now, session);
}

/** Take a chair and bring coins to it. */
export async function sit(userId: string, input: PokerSitInput): Promise<void> {
	assertBuyIn(input.table, input.coins);
	await ensureOpenRound(input.table);
	try {
		await step((session) => takeChair(idOf(userId), input, session));
	} catch (error) {
		// Somebody took the chair in the same moment.
		throw isDuplicateKey(error) ? chairTaken() : error;
	}
}

/* ------------------------------- topping up ------------------------------- */

async function addCoins(
	userId: ObjectId,
	{ coins, table }: PokerTopUpInput,
	session: Session
): Promise<void> {
	const now = new Date();
	await assertNotTradeBanned({ userId }, [], now, session);
	const stack = await ownStack(userId, table, session);
	const loaded = await loadTable(table, session);
	if (hasCards(seatIn(loaded, userId))) {
		throw new CasinoError(
			409,
			"IN_HAND",
			"You can add coins when this hand is over."
		);
	}
	assertBuyIn(table, stack.coins + coins);
	await stakeCoins(pokerRef(stack._id), userId, coins, session);
	await CasinoTableStackModel.updateOne(
		{ _id: stack._id },
		{
			$inc: { coins },
			// The chair was only kept: with coins again, the player is back.
			...(stack.coins === 0 ? { $unset: { outSince: 1 } } : {}),
		},
		{ session }
	);
	await touchTable(table, now, session);
}

/** Bring more coins, between two hands or after folding. */
export const topUp = (userId: string, input: PokerTopUpInput): Promise<void> =>
	step((session) => addCoins(idOf(userId), input, session));

/* ------------------------------- sitting out ------------------------------ */

async function setOut(
	userId: ObjectId,
	{ out, table }: PokerSitOutInput,
	session: Session
): Promise<void> {
	const now = new Date();
	const stack = await ownStack(userId, table, session);
	if (!(out || stack.coins > 0)) {
		throw new CasinoError(
			400,
			"BUY_IN",
			"Your coins are gone. Add some to play on."
		);
	}
	// A second request to sit out does not start the break again.
	const change = out
		? { $set: { outSince: stack.outSince ?? now } }
		: { $set: { misses: 0 }, $unset: { outSince: 1 } };
	await CasinoTableStackModel.updateOne({ _id: stack._id }, change, {
		session,
	});
	await touchTable(table, now, session);
}

/** Sit out from the next hand on, or come back. */
export const sitOut = (
	userId: string,
	input: PokerSitOutInput
): Promise<void> => step((session) => setOut(idOf(userId), input, session));

/* --------------------------------- leaving -------------------------------- */

async function standUpNow(
	userId: ObjectId,
	{ table }: PokerLeaveInput,
	session: Session
): Promise<void> {
	const now = new Date();
	// First, so that `store` below finds the player on the way out.
	const stack = await CasinoTableStackModel.findOneAndUpdate(
		{ game: POKER, table, userId },
		{ $set: { leaving: true } },
		{ returnDocument: "after", session }
	).lean<StackRow>();
	if (!stack) {
		return;
	}
	const loaded = await loadTable(table, session);
	const seat = seatIn(loaded, userId);
	const places = placesOf(loaded.round);
	if (!(seat && places && hasCards(seat))) {
		await standUp(stack._id, session);
		await touchTable(table, now, session);
		return;
	}
	if (stack.coins === 0) {
		// All in: nothing is left to decide, so the hand is played to its end and
		// what it pays goes to the wallet then.
		await touchTable(table, now, session);
		return;
	}
	const place = seat.position;
	const stored = await store(
		loaded,
		places,
		foldSeat(handOf(loaded), place),
		{ now, session },
		{ missed: false, place }
	);
	if (!stored) {
		throw new Error(`Poker hand #${loaded.round.number} moved while leaving`);
	}
}

/**
 * Leave a table with everything in front of the player; a hand that runs is
 * folded. Leaving twice, or a table nobody sits at, changes nothing.
 */
export const leave = (userId: string, input: PokerLeaveInput): Promise<void> =>
	step((session) => standUpNow(idOf(userId), input, session));

/* ------------------------------- long breaks ------------------------------ */

async function endBreak(
	stackId: ObjectId,
	since: Date,
	now: Date,
	session: Session
): Promise<void> {
	const stack = await CasinoTableStackModel.findOne({
		_id: stackId,
		outSince: { $lte: since },
	})
		.session(session)
		.lean<StackRow>();
	if (!stack) {
		return;
	}
	const loaded = await loadTable(stack.table, session);
	// Still plays the hand they sat out from: the next run takes the chair.
	if (hasCards(seatIn(loaded, stack.userId))) {
		return;
	}
	await giveChairAway(
		stackId,
		"You sat out for a long time, so your chair was given away.",
		now,
		session
	);
	await touchTable(stack.table, now, session);
}

/** Give away the chairs of players who sat out too long; what failed. */
export async function endBreaks(now: Date): Promise<string[]> {
	const since = new Date(now.getTime() - POKER_BREAK_MS);
	const due = await CasinoTableStackModel.find({
		game: POKER,
		outSince: { $lte: since },
	})
		.select("_id")
		.lean<{ _id: ObjectId }[]>();
	const failed: string[] = [];
	for (const { _id } of due) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction per chair
			await step((session) => endBreak(_id, since, now, session));
		} catch (error) {
			failed.push(`${_id}: ${String(error)}`);
		}
	}
	return failed;
}
