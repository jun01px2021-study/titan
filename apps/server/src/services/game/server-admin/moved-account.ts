// The account a player was moved away from (#246) stays locked: staff in the
// game cannot unban it. The website refuses the same (services/admin/ban-unban).
import { type mongoose, UserModel } from "@hype/db";

import type { EventCtx } from "../core/registry";

export async function refuseMovedAccount(
	ctx: EventCtx,
	steamId: string,
	session: mongoose.ClientSession
): Promise<void> {
	const moved = await UserModel.exists({
		movedAt: { $type: "date" },
		steamId,
	}).session(session);
	if (moved) {
		ctx.reject(
			"ACCOUNT_MOVED",
			"This account was moved to another Steam account and stays locked"
		);
	}
}
