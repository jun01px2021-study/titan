// Closing the poker tables (#848), also in the middle of a hand: every coin in
// the stacks and in the pots goes back to whoever brought it there, and all
// chairs are free. For the weekly Lucky Coins reset
// (../coinflip/return-held-coins.ts) and while the flag `poker` is off
// (../../jobs/poker-play.ts).
import { POKER_TABLES, type PokerTable } from "@hype/contracts/poker-rules";
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	CasinoTableStackModel,
	NotificationModel,
} from "@hype/db";

import { returnCoins } from "../coinflip/escrow";
import { load, openRound } from "./poker-rounds";
import { pokerRef, step, touchTable } from "./poker-stacks";
import type { ObjectId, Session } from "./types";

interface Owed {
	coins: number;
	refId: ObjectId;
	userId: ObjectId;
}

/** Each player once: the stack, and what is in the pots of an open hand. */
function owedTo(
	rows: readonly { _id: ObjectId; coins: number; userId: ObjectId }[]
): Owed[] {
	const owed = new Map<string, Owed>();
	for (const { _id, coins, userId } of rows) {
		const key = String(userId);
		const before = owed.get(key);
		owed.set(key, {
			coins: (before?.coins ?? 0) + coins,
			refId: before?.refId ?? _id,
			userId,
		});
	}
	return [...owed.values()].filter(({ coins }) => coins > 0);
}

/** False when nobody was at the table. */
async function closeTable(
	table: PokerTable,
	now: Date,
	message: string,
	session: Session
): Promise<boolean> {
	const loaded = await load({ table }, session);
	if (!loaded) {
		return false;
	}
	const { round, seats, stacks } = loaded;
	if (seats.length + stacks.length === 0) {
		return false;
	}
	// The stacks first: they are what the coins of a player are booked on.
	const owed = owedTo([...stacks, ...seats]);
	for (const { coins, refId, userId } of owed) {
		// biome-ignore lint/performance/noAwaitInLoops: one session, one write at a time
		await returnCoins(pokerRef(refId), userId, coins, session);
	}
	await CasinoTableStackModel.deleteMany(
		{ _id: { $in: stacks.map((stack) => stack._id) } },
		{ session }
	);
	await NotificationModel.insertMany(
		owed.map(({ userId }) => ({
			category: "casino" as const,
			createdAt: now,
			message,
			payload: { href: "/arcade/poker" },
			recipientId: userId,
			title: "Your Lucky Coins from the poker table",
			type: "poker.refunded",
		})),
		{ session }
	);
	if (seats.length === 0) {
		await touchTable(table, now, session);
		return true;
	}
	const end = { $set: { settledAt: now, status: "refunded" as const } };
	await CasinoTableSeatModel.updateMany(
		{ roundId: round._id, status: "open" },
		end,
		{ session }
	);
	await CasinoTableRoundModel.updateOne(
		{ _id: round._id, status: "open" },
		end,
		{ session }
	);
	// Everybody starts new, and so do the button and the blinds.
	await openRound(table, session, now, null);
	return true;
}

/** Give every coin at the poker tables back; how many tables were closed. */
export async function refundPokerTables(
	now: Date,
	message: string
): Promise<number> {
	let closed = 0;
	for (const table of POKER_TABLES) {
		// biome-ignore lint/performance/noAwaitInLoops: one transaction per table
		if (await step((s) => closeTable(table, now, message, s))) {
			closed += 1;
		}
	}
	return closed;
}
