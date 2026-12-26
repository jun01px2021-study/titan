// Is the Titan launcher set up on an account (#45)? The launcher signs in with
// its own Better Auth session, whose user agent is "TitanDesktop/<version>"
// (apps/desktop state.rs), and signing out deletes that session. A launcher
// that is signed out, or not opened until its sign-in ran out, reads as false.
import { type mongoose, SessionModel } from "@hype/db";

const LAUNCHER_UA = /^TitanDesktop\//;

export async function hasLauncher(
	userId: string | mongoose.Types.ObjectId,
	now: Date
): Promise<boolean> {
	const session = await SessionModel.exists({
		expiresAt: { $gt: now },
		// A staff member looking at the account is not the player.
		impersonatedBy: null,
		userAgent: LAUNCHER_UA,
		userId,
	});
	return session !== null;
}
