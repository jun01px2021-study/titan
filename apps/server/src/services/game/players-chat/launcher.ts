// Does a player use the Titan launcher (#45)? The launcher signs in with its
// own Better Auth session, whose user agent is "TitanDesktop/<version>"
// (apps/desktop state.rs), and signing out deletes that session. So a live one
// means the launcher is set up on that account. A launcher that is signed out,
// or not opened until its sign-in ran out, reads as false.
import { SessionModel, UserModel } from "@hype/db";

const LAUNCHER_UA = /^TitanDesktop\//;

export async function hasLauncher(
	steamId: string,
	now = new Date()
): Promise<boolean> {
	const user = await UserModel.findOne({ steamId }, { _id: 1 }).lean();
	if (!user) {
		return false;
	}
	const session = await SessionModel.exists({
		expiresAt: { $gt: now },
		// A staff member looking at the account is not the player.
		impersonatedBy: null,
		userAgent: LAUNCHER_UA,
		userId: user._id,
	});
	return session !== null;
}
