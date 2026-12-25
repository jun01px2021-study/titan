import { hasRole, type Role } from "@hype/auth/role-rank";
import {
	accessRole,
	type SavedStaffAccess,
	type StaffAccessKey,
} from "@hype/contracts/staff-access";
import type { Route } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { adminPathOf } from "@/lib/admin-path";
import { FullSignInError } from "@/lib/full-sign-in";
import { getMe } from "@/lib/session";
import type { Me } from "@/lib/types";

/**
 * Server-side gate for admin pages: redirects to sign-in when signed out and
 * 404s when the role is too low (the API enforces the same rules). A staff
 * member whose second step is still to come (#484) goes to /two-step. The
 * in-game sign-in never has a staff role (#1561), so it gets the "Continue
 * with Steam" screen of the error boundary instead of a 404. Uses the
 * request-cached `getMe()`, so the layout and the page share one lookup.
 * @example
 * export default async function Page() {
 *   const me = await requireAdminRole("admin", "/admin/commerce");
 * }
 */
export const requireAdminRole = (
	min: Role,
	callbackURL?: Route | string
): Promise<Me> => gate(() => min, callbackURL);

/**
 * `requireAdminRole` for a page that is one feature of
 * `@hype/contracts/staff-access`: the role the owner chose on
 * /admin/staff/access opens it (#498).
 */
export const requireAdminAccess = (
	key: StaffAccessKey,
	callbackURL?: Route | string
): Promise<Me> => gate((saved) => accessRole(key, saved), callbackURL);

async function gate(
	lowest: (saved: SavedStaffAccess | undefined) => Role,
	callbackURL?: Route | string
): Promise<Me> {
	const me = await getMe();
	if (!me) {
		const back = callbackURL ?? (await requestedAdminPath());
		redirect(`/login?callbackURL=${encodeURIComponent(back)}`);
	}
	const min = lowest(me.staffAccess);
	const step = me.twoStep;
	const closed = step?.state === "confirm" || step?.state === "setup";
	// While it is closed `me.user.role` is "user"; `twoStep` has the real one.
	if (step && closed && hasRole(step.role, min)) {
		const next = callbackURL ?? (await requestedAdminPath());
		redirect(`/two-step?next=${encodeURIComponent(next)}`);
	}
	if (me.inGame) {
		throw new FullSignInError();
	}
	if (!hasRole(me.user.role, min)) {
		notFound();
	}
	return me;
}

/**
 * The admin page being requested (set by `proxy.ts`), so signing in from the
 * layout's redirect returns to it instead of the console home.
 */
async function requestedAdminPath(): Promise<string> {
	return adminPathOf((await headers()).get("x-request-path"));
}
