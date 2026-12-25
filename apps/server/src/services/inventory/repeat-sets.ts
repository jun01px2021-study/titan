// How many supply crates a player crafted from a trading card set before
// (#2038). The first crate of each set is an ordinary one, the shop does not
// buy the items of later ones. Craft, Auto craft and the in-game menu ask here.
import { CheatCodeLockModel, mongoose } from "@hype/db";

import { cardSetsOf } from "../medals/progress";
import type { ClientSession, Owner } from "./items";

/**
 * Sets of `seriesId` the owner crafted so far. Two crafts of one player write
 * the same lock row first, so one of them retries (WriteConflict) and counts
 * the other's.
 */
export async function craftedBefore(
	owner: Owner,
	seriesId: number,
	session: ClientSession
): Promise<number> {
	await CheatCodeLockModel.updateOne(
		{ key: `card-sets:${String(owner.userId)}` },
		{ $inc: { n: 1 } },
		{ session, upsert: true }
	);
	const sets = await cardSetsOf(
		new mongoose.Types.ObjectId(String(owner.userId)),
		session
	);
	return sets.find(({ series }) => series === seriesId)?.crafted ?? 0;
}
