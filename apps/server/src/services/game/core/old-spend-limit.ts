// One-time data step (#1902): three official servers still stored the old
// default of `creditsSpentCents`, $1,000,000 an hour, as if staff had picked
// it. The stored value goes, so they follow the default like every other
// server. Any other stored limit was set by staff on purpose and stays. A
// marker in `data_migrations` makes a re-run a no-op, so staff can pick that
// same amount later; the `game-old-spend-limit` job runs it at each deploy
// (jobs/pkg-game.ts).
import { GameServerModel, mongoose } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { forgetServerTokens } from "../../servers/tokens";

export const OLD_SPEND_LIMIT_ID = "game-old-spend-limit";
/** The default before 17 Dec 2026, in cents. */
export const OLD_SPEND_LIMIT_CENTS = 100_000_000;

interface Marker {
	_id: string;
	at: Date;
	/** The servers whose stored limit was removed (for an undo). */
	servers: string[];
}

const markers = () => mongoose.connection.collection<Marker>("data_migrations");

async function runOnce(
	now: Date,
	session: mongoose.ClientSession
): Promise<string[] | null> {
	const ran = await markers().findOne({ _id: OLD_SPEND_LIMIT_ID }, { session });
	if (ran) {
		return null;
	}
	const rows = await GameServerModel.find(
		{ "budgets.creditsSpentCents": OLD_SPEND_LIMIT_CENTS },
		{ _id: 1 },
		{ session }
	).lean();
	if (rows.length > 0) {
		await GameServerModel.updateMany(
			{
				_id: { $in: rows.map((r) => r._id) },
				"budgets.creditsSpentCents": OLD_SPEND_LIMIT_CENTS,
			},
			{ $unset: { "budgets.creditsSpentCents": 1 } },
			{ session }
		);
	}
	const servers = rows.map((r) => String(r._id));
	await markers().insertOne(
		{ _id: OLD_SPEND_LIMIT_ID, at: now, servers },
		{ session }
	);
	return servers;
}

/** Set once this process saw the marker, so the job stops asking. */
let done = false;

/** Run the step once; null when it ran before (here or on another replica). */
export async function clearOldSpendLimitOnce(
	now = new Date()
): Promise<string[] | null> {
	if (done) {
		return null;
	}
	try {
		const servers = await withTransaction((session) => runOnce(now, session));
		done = true;
		for (const id of servers ?? []) {
			forgetServerTokens(new mongoose.Types.ObjectId(id));
		}
		return servers;
	} catch (error) {
		// Another replica wrote the marker first.
		if (isDuplicateKeyError(error)) {
			done = true;
			return null;
		}
		throw error;
	}
}

/** Tests: forget that this process saw the marker. */
export function resetOldSpendLimitMemo() {
	done = false;
}
