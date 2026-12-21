// Medals as items (#769): a medal stays with the player who earned it. The
// item gateway calls `assertNoMedals` before a copy leaves its owner (a
// trade, a buy order, a market listing, a game stake, a giveaway, a Secret
// Santa parcel), so no path, old or new, can move one. The pickers and
// policy checks (market/tradable.ts) refuse them earlier with the same
// message; this is the floor under all of them.
import { DomainError } from "@hype/contracts/errors";
import { type mongoose, StoreItemModel } from "@hype/db";

import { cached } from "../stats/cache";

type Id = string | mongoose.Types.ObjectId;

export const MEDAL_LOCKED_MESSAGE =
	"Medals stay with the player who earned them: they can't be traded, listed, staked or given.";

/** The error every refused medal move throws (409 MEDAL_LOCKED). */
export const medalLockedError = (): DomainError =>
	new DomainError(409, "MEDAL_LOCKED", MEDAL_LOCKED_MESSAGE);

/**
 * The store item ids of every medal (about 130 at most), cached a minute:
 * the stake pickers leave them out. A medal made within that minute is
 * still refused by `assertNoMedals` when staked.
 */
export function medalItemIds(): Promise<mongoose.Types.ObjectId[]> {
	return cached("medals:item-ids", 60_000, async () => {
		const rows = await StoreItemModel.find(
			{ medalKey: { $type: "string" } },
			{ _id: 1 }
		).lean<{ _id: mongoose.Types.ObjectId }[]>();
		return rows.map((row) => row._id);
	});
}

/** Whether any of the store items `itemIds` is a medal. */
export async function anyMedal(
	itemIds: readonly Id[],
	session?: mongoose.ClientSession
): Promise<boolean> {
	if (itemIds.length === 0) {
		return false;
	}
	const hit = await StoreItemModel.exists({
		_id: { $in: [...itemIds] },
		medalKey: { $type: "string" },
	}).session(session ?? null);
	return hit !== null;
}

/** Throw MEDAL_LOCKED when any of the store items `itemIds` is a medal. */
export async function assertNoMedals(
	itemIds: readonly Id[],
	session?: mongoose.ClientSession
): Promise<void> {
	if (await anyMedal(itemIds, session)) {
		throw medalLockedError();
	}
}
