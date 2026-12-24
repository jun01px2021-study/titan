// What a ban for every server does to the sessions of the banned account
// (#835). A player keeps them: the lockout (lib/ban-gate.ts) refuses all but
// the ban page and the appeal, the launcher shows the ban, and a lift gives
// access back without a new sign-in. Staff are exempt from the lockout, so a
// banned staff member is signed out instead, and the sign-in refuses them.
import { hasRole } from "@hype/auth/lib/roles";
import { type mongoose, SessionModel, UserModel } from "@hype/db";

/** Inside the ban's transaction. Returns whether the account was signed out. */
export async function signOutBannedStaff(
	userId: mongoose.Types.ObjectId | string,
	session: mongoose.ClientSession
): Promise<boolean> {
	const user = await UserModel.findById(userId, { role: 1 })
		.session(session)
		.lean<{ role?: string | null }>();
	if (!hasRole(user?.role ?? "user", "mod")) {
		return false;
	}
	await SessionModel.deleteMany({ userId }, { session });
	return true;
}
