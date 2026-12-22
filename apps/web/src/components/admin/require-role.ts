import { hasRole, type Role } from "@hype/auth/role-rank";
import type { Route } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { adminPathOf } from "@/lib/admin-path";
import { getMe } from "@/lib/session";
import type { Me } from "@/lib/types";

/**
 * Server-side gate for admin pages: redirects to sign-in when signed out and
 * 404s when the role is too low (the API enforces the same rules). A staff
 * member whose second step is still to come (#484) goes to /two-step. Uses the
 * request-cached `getMe()`, so the layout and the page share one lookup.
 * @example
 * export default async function Page() {
 *   const me = await requireAdminRole("admin", "/admin/commerce");
 * }
 */
export async function requireAdminRole(
	min: Role,
	callbackURL?: Route | string
): Promise<Me> {
	const me = await getMe();
	if (!me) {
		const back = callbackURL ?? (await requestedAdminPath());
		redirect(`/login?callbackURL=${encodeURIComponent(back)}`);
	}
	const gate = me.twoStep;
	const closed = gate?.state === "confirm" || gate?.state === "setup";
	// While it is closed `me.user.role` is "user"; the gate has the real one.
	if (gate && closed && hasRole(gate.role, min)) {
		const next = callbackURL ?? (await requestedAdminPath());
		redirect(`/two-step?next=${encodeURIComponent(next)}`);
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
