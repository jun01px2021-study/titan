// The XP bonus of a Buddy Bond (#935) a player has at a moment. Apart from
// ./buddy.ts so economy/boosts.ts can read it without the event handlers.
import { BuddyBondModel, type mongoose } from "@hype/db";

import type { ObjectId } from "../core/types";

/** Additive, in percent. The same for one bond and for several. */
export const BUDDY_BOND_PCT = 25;

/** The percentage for this player on this server right now, 0 without a bond. */
export async function buddyBondPct(
	ctx: {
		occurredAt: Date;
		server: { _id: ObjectId };
		session?: mongoose.ClientSession;
	},
	userId: mongoose.Types.ObjectId | string
): Promise<number> {
	const at = ctx.occurredAt;
	const bond = await BuddyBondModel.findOne(
		{
			$or: [{ userId }, { buddyUserId: userId }],
			expiresAt: { $gt: at },
			nearUntil: { $gt: at },
			serverId: ctx.server._id,
		},
		{ _id: 1 },
		{ session: ctx.session }
	).lean();
	return bond ? BUDDY_BOND_PCT : 0;
}
