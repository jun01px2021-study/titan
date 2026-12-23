import type { Route } from "next";

/*
 * Team levels (#1333, called Admin XP before, #1164) are part of the Team
 * page's one table; `?staff=` opens one staff member's XP. The addresses, for
 * the page itself and for the old /admin/admin-xp page's redirect (a server
 * page): no "use client" here.
 */

/** The Team page. */
export const TEAM_PAGE = "/admin/staff";
/** The staff member whose XP is shown, by user id. */
export const STAFF_PARAM = "staff";
/** The page of that staff member's XP history. */
export const XP_PAGE_PARAM = "xpPage";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** A user id from the address, or "" when it is not one. */
export function staffIdOf(value: string | null | undefined): string {
	return value && OBJECT_ID.test(value) ? value : "";
}

/** A history page number from the address, never below 1. */
export function xpPageOf(value: string | null | undefined): number {
	return Math.max(1, Math.floor(Number(value)) || 1);
}

/**
 * The Team page: the table, or with `staff` one staff member's XP and history
 * page `page`. `keep` is the address's query: the
 * Team page's own filters (search, order) stay as they are.
 */
export function teamLevelsHref(staff?: string, page = 1, keep = ""): Route {
	const qs = new URLSearchParams(keep);
	qs.delete(STAFF_PARAM);
	qs.delete(XP_PAGE_PARAM);
	const id = staffIdOf(staff);
	if (id) {
		qs.set(STAFF_PARAM, id);
		if (page > 1) {
			qs.set(XP_PAGE_PARAM, String(Math.floor(page)));
		}
	}
	const query = qs.toString();
	return `${TEAM_PAGE}${query ? `?${query}` : ""}` as Route;
}
