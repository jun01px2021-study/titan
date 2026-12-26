// Closing live trades (#535) without a player's press: the clean-up job and
// a ban.
import { LiveTradeModel } from "@hype/db";

import type { ObjectId, Session } from "./common";
import { isChanged, settleNow, tell } from "./live-trade-checks";
import { saveTable, seatOf, type TableRow } from "./live-trade-store";

/**
 * Closes what nobody looks at any more: old invites and tables both players
 * left. A table with somebody at it moves on by their page's own reports.
 */
export async function sweepLiveTrades(
	at: Date,
	limit = 500
): Promise<{ closed: number; looked: number }> {
	const rows = await LiveTradeModel.find({ open: true })
		.sort({ _id: 1 })
		.limit(limit)
		.lean<TableRow[]>();
	let closed = 0;
	for (const row of rows) {
		// biome-ignore lint/performance/noAwaitInLoops: one small write after the other, a background job is in no hurry
		const next = await settleNow(row, at.getTime());
		if (isChanged(row, next)) {
			// Null: a player was faster, and their press looked at the time too.
			const saved = await saveTable(row, next);
			closed += saved && !saved.open ? 1 : 0;
		}
	}
	return { closed, looked: rows.length };
}

/** A ban ends the player's open tables, in the ban's own transaction. */
export async function closeLiveTradesOnBan(
	userId: ObjectId,
	at: Date,
	session: Session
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
