// What every casino table does with its rounds (#848), whatever the game: one
// open round at a table, made when there is none, and the sweep over the
// rounds whose time is up.
import { type CasinoTableGame, CasinoTableRoundModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { isDuplicateKey } from "./errors";
import type { ObjectId, Session } from "./types";

/** Tries at a first round, when others open one at the same moment. */
const OPEN_TRIES = 4;

/** The open round `find` reads; `open` makes one when there is none. */
export async function findOrOpen<T>(
	find: () => Promise<T | null>,
	open: (session: Session) => Promise<void>,
	name: string
): Promise<T> {
	for (let i = 0; i < OPEN_TRIES; i += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: each try reads what the last one made
		const row = await find();
		if (row) {
			return row;
		}
		try {
			await withTransaction(open);
		} catch (error) {
			if (!isDuplicateKey(error)) {
				throw error;
			}
		}
	}
	const row = await find();
	if (!row) {
		throw new Error(`Could not open a ${name}`);
	}
	return row;
}

export interface DueRun {
	/** Rounds that failed; the next run tries them again. */
	failed: string[];
	/** Rounds that moved on. */
	moved: number;
}

/** Run `goOn` on every open round of `game` whose time is up. */
export async function runDueRounds(
	game: CasinoTableGame,
	now: Date,
	goOn: (roundId: ObjectId) => Promise<unknown>
): Promise<DueRun> {
	const due = await CasinoTableRoundModel.find({
		closesAt: { $lte: now },
		game,
		status: "open",
	})
		.select("_id")
		.lean<{ _id: ObjectId }[]>();
	const result: DueRun = { failed: [], moved: 0 };
	for (const { _id } of due) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one transaction per round
			if (await goOn(_id)) {
				result.moved += 1;
			}
		} catch (error) {
			result.failed.push(`${_id}: ${String(error)}`);
		}
	}
	return result;
}
