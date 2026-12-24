// The players at the poker tables (#848) and the Lucky Coins in front of them.
// Coins leave a wallet when somebody sits down or tops up, and reach one when
// that player stands up, never in between: `standUp` deletes the row and pays
// its coins in one transaction, so a stack is paid once, or not at all.
//
// Every change at a table also writes its open round (`touchTable`, or `store`
// in ./poker-rounds.ts). Two changes at the same moment meet there, and one of
// them starts again and sees the other.
import { POKER_PAUSE_MS, type PokerTable } from "@hype/contracts/poker-rules";
import {
	CasinoTableRoundModel,
	CasinoTableStackModel,
	NotificationModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { awardCoins, type GameRef } from "../coinflip/escrow";
import { cached, clearCache } from "../stats/cache";
import type { ObjectId, Session } from "./types";

export const POKER = "poker" as const;

export interface StackRow {
	_id: ObjectId;
	coins: number;
	createdAt: Date;
	leaving: boolean;
	misses: number;
	outSince?: Date | null;
	owes: boolean;
	position: number;
	table: PokerTable;
	userId: ObjectId;
}

/** `refId` is the stack: one visit to a table, from sitting down to leaving. */
export const pokerRef = (refId: ObjectId): GameRef => ({
	refId,
	refType: "Poker",
});

/* -------------------------------- the cache ------------------------------- */

const CACHE = "poker:shared:";
/** Every open tab asks for the same table: worked out once in this time. */
const SHARED_MS = 500;

/** For what everybody may see. Never put a hidden card in it. */
export const sharedTable = <T>(name: string, compute: () => Promise<T>) =>
	cached(`${CACHE}${name}`, SHARED_MS, compute);

/** Call after every write (commit). */
export const invalidatePoker = () => clearCache(CACHE);

/** One step at a table: everything in it happens, or nothing does. */
export const step = <T>(run: (session: Session) => Promise<T>): Promise<T> =>
	withTransaction(run).finally(invalidatePoker);

/* -------------------------------- the stacks ------------------------------ */

/** Everybody at a table, by chair. */
export const stacksAt = (
	table: PokerTable,
	session?: Session
): Promise<StackRow[]> =>
	CasinoTableStackModel.find(
		{ game: POKER, table },
		null,
		session ? { session } : {}
	)
		.sort({ position: 1 })
		.lean<StackRow[]>()
		.exec();

/** Is dealt in at the next hand. */
export const isReady = (stack: StackRow): boolean =>
	stack.coins > 0 && !(stack.leaving || stack.outSince);

/** When the next hand is dealt: a short time after two players are ready. */
export const nextDeal = (
	stacks: readonly StackRow[],
	now: Date,
	set?: Date | null
): Date | null =>
	stacks.filter(isReady).length < 2
		? null
		: (set ?? new Date(now.getTime() + POKER_PAUSE_MS));

/** Take a player off the table and pay what is in front of them, once. */
export async function standUp(
	stackId: ObjectId,
	session: Session
): Promise<StackRow | null> {
	const gone = await CasinoTableStackModel.findOneAndDelete(
		{ _id: stackId },
		{ session }
	).lean<StackRow>();
	if (gone && gone.coins > 0) {
		await awardCoins(pokerRef(gone._id), gone.userId, gone.coins, session);
	}
	return gone;
}

/** The same for a player who did not ask for it, with a word about why. */
export async function giveChairAway(
	stackId: ObjectId,
	why: string,
	now: Date,
	session: Session
): Promise<void> {
	const gone = await standUp(stackId, session);
	if (!gone || gone.coins === 0) {
		return;
	}
	await NotificationModel.create(
		[
			{
				category: "casino",
				createdAt: now,
				message: `${why} Your Lucky Coins are back in your wallet.`,
				payload: { href: "/arcade/poker" },
				recipientId: gone.userId,
				title: "Your chair at the poker table",
				type: "poker.stood-up",
			},
		],
		{ session }
	);
}

/** Write the open round after a change at its table; set or stop its clock. */
export async function touchTable(
	table: PokerTable,
	now: Date,
	session: Session
): Promise<void> {
	const round = await CasinoTableRoundModel.findOne({
		game: POKER,
		status: "open",
		table,
	})
		.session(session)
		.lean<{ _id: ObjectId; closesAt?: Date | null; phase: string }>();
	if (!round) {
		return;
	}
	// The clock of a hand that runs is the one of the turn.
	const deal =
		round.phase === "playing"
			? round.closesAt
			: nextDeal(await stacksAt(table, session), now, round.closesAt);
	await CasinoTableRoundModel.updateOne(
		{ _id: round._id, status: "open" },
		{
			$inc: { changes: 1 },
			...(deal ? { $set: { closesAt: deal } } : { $unset: { closesAt: 1 } }),
		},
		{ session }
	);
}
