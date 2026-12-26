// Closing live trades (#535) without a player's press: the clean-up job, a ban
// and a deleted account.
import { LiveTradeModel } from "@hype/db";

import type { ObjectId, Session } from "./common";
import { isChanged, settleNow, tell } from "./live-trade-checks";
import { saveTable, seatOf, type TableRow } from "./live-trade-store";

/**
 * Closes what nobody looks at any more: old invites and tables both players
 * left. A table with somebody at it moves on by their page's own reports.
 * Looks at every open table, `batch` at a time.
 */
export async function sweepLiveTrades(
	at: Date,
	batch = 500
): Promise<{ closed: number; looked: number }> {
	let closed = 0;
	let looked = 0;
	let after: ObjectId | null = null;
	for (;;) {
		// biome-ignore lint/performance/noAwaitInLoops: the next batch starts where this one ended
		const rows: TableRow[] = await LiveTradeModel.find({
			...(after ? { _id: { $gt: after } } : {}),
			open: true,
		})
			.sort({ _id: 1 })
			.limit(batch)
			.lean<TableRow[]>();
		for (const row of rows) {
			// biome-ignore lint/performance/noAwaitInLoops: one small write after the other, a background job is in no hurry
			const next = await settleNow(row, at.getTime());
			if (isChanged(row, next)) {
				// Null: a player was faster, and their press looked at the time too.
				const saved = await saveTable(row, next);
				closed += saved && !saved.open ? 1 : 0;
			}
		}
		looked += rows.length;
		after = rows.at(-1)?._id ?? null;
		if (rows.length < batch || !after) {
			return { closed, looked };
		}
	}
}

/** Cancels the player's open tables, as if they pressed it themselves. */
async function cancelTables(
	userId: ObjectId,
	at: Date,
	session?: Session
): Promise<number> {
	const rows = await LiveTradeModel.find(
		{ $or: [{ redId: userId }, { bluId: userId }], open: true },
		null,
		{ session }
	).lean<TableRow[]>();
	for (const row of rows) {
		const seat = seatOf(row, userId) ?? "red";
		const { taxPercent } = row;
		const state = tell(row.state, { seat, type: "cancel" }, at.getTime());
		// biome-ignore lint/performance/noAwaitInLoops: writes inside one transaction run one after the other
		await saveTable(row, { state, taxPercent }, session);
	}
	return rows.length;
}

/** A ban ends the player's open tables, in the ban's own transaction. */
export const closeLiveTradesOnBan = (
	userId: ObjectId,
	at: Date,
	session: Session
): Promise<number> => cancelTables(userId, at, session);

/** Times a table is cancelled again when the other player was faster. */
const TRIES = 5;

/**
 * A deleted account leaves its open tables, and what it wrote there goes. The
 * other player's lines and the record of the trade stay. Answers how many
 * tables lost lines.
 */
export async function eraseLiveTrades(
	userId: ObjectId,
	at: Date
): Promise<number> {
	let open = await cancelTables(userId, at);
	for (let tries = 0; open > 0 && tries < TRIES; tries += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: looks again until none is open
		open = await cancelTables(userId, at);
	}
	if (open > 0) {
		throw new Error("a live trade of a deleted account is still open");
	}
	// A closed table takes no new line, so none can follow.
	const [red, blu] = await Promise.all([
		LiveTradeModel.updateMany(
			{ "messages.seat": "red", redId: userId },
			{ $pull: { messages: { seat: "red" } } },
			{ timestamps: false }
		),
		LiveTradeModel.updateMany(
			{ bluId: userId, "messages.seat": "blu" },
			{ $pull: { messages: { seat: "blu" } } },
			{ timestamps: false }
		),
	]);
	return red.modifiedCount + blu.modifiedCount;
}
