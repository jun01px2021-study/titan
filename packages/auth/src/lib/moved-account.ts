// An account a player was moved away from (#246, services/admin/account-moves
// of the server) stays locked: nobody signs in to it again. Checked at the
// Steam sign-in and once more when a session is made, so an email link, a
// launcher and a game page are refused with the same words.
import { UserModel } from "@hype/db";
import { APIError } from "better-auth/api";

export const ACCOUNT_MOVED_CODE = "ACCOUNT_MOVED";
export const ACCOUNT_MOVED_MESSAGE =
	"This account was moved to another Steam account. Sign in with that one.";

/** Throws when a move locked this account. */
export async function refuseMovedAccount(userId: string): Promise<void> {
	const moved = await UserModel.exists({
		_id: userId,
		movedAt: { $type: "date" },
	});
	if (moved) {
		throw APIError.from("FORBIDDEN", {
			code: ACCOUNT_MOVED_CODE,
			message: ACCOUNT_MOVED_MESSAGE,
		});
	}
}

/** Better Auth's hook before a session is written. */
export const refuseMovedSession = (session: {
	userId: unknown;
}): Promise<void> => refuseMovedAccount(String(session.userId));
