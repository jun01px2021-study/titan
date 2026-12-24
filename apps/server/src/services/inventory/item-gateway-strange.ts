// The item gateway for the kill count of a Strange copy (#316, #1358). Both
// functions change only `strange.kills` of the row, in place (same `_id`, same
// owner, same serial) and in the caller's transaction. Which kills count is
// decided by ../game/maps/strange-kills.ts, moving them by ./strange.ts.
import { InventoryItemModel, type mongoose } from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;
type ClientSession = mongoose.ClientSession;
type Id = string | ObjectId;

export interface StrangeKills {
	kills: number;
	rowId: ObjectId;
	userId: ObjectId;
}

/** Add kills to Strange copies, each only while that player still holds it. */
export async function addStrangeKills(
	counts: readonly StrangeKills[],
	session: ClientSession
): Promise<void> {
	await InventoryItemModel.bulkWrite(
		counts.map(({ kills, rowId, userId }) => ({
			updateOne: {
				filter: { _id: rowId, userId },
				update: { $inc: { "strange.kills": kills } },
			},
		})),
		{ session }
	);
}

/** Set the count of a copy `userId` holds to 0: its kills go to another copy. */
export async function clearStrangeKills(
	rowId: Id,
	userId: Id,
	session: ClientSession
): Promise<void> {
	await InventoryItemModel.updateOne(
		{ _id: rowId, userId },
		{ $set: { "strange.kills": 0 } },
		{ session }
	);
}
