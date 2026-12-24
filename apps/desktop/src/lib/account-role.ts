import type { Account } from "./types";

/** The account's role, also while staff tools wait for the second step (#484). */
export const accountRole = (me: Account): string =>
	me.twoStep?.role ?? me.user.role;

/**
 * Titan+ of your own. `me.plus` is also true for staff without it, so for them
 * the end date decides; an older launcher core does not send it.
 */
export const hasOwnPlus = (me: Account, now = Date.now()): boolean =>
	accountRole(me) === "user"
		? me.plus
		: Date.parse(me.profile?.plusUntil ?? "") > now;
