// The item gateway for the SteamID64 written on a copy (#246). When a player
// moves to another Steam account, the locked account keeps its own medals and
// gets the old SteamID64: its rows follow, in place (same `_id`, same owner,
// same serial) and in the caller's transaction.
import { InventoryItemModel, type mongoose } from "@hype/db";

/** Write another SteamID64 on the copies `userId` holds. */
export async function relabelSteamId(
	userId: mongoose.Types.ObjectId,
	{ from, to }: { from: string; to: string },
	session: mongoose.ClientSession
): Promise<void> {
	await InventoryItemModel.updateMany(
		{ steamId: from, userId },
		{ $set: { steamId: to } },
		{ session, timestamps: false }
	);
}
