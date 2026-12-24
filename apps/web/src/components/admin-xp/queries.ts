"use client";

import type { AdminXpEventRow, AdminXpSummary } from "@hype/contracts/admin-xp";
import type {
	StaffActivity,
	StaffActivityDays,
} from "@hype/contracts/staff-activity";
import type { TeamList } from "@hype/contracts/staff-people";
import {
	keepPreviousData,
	useInfiniteQuery,
	useQuery,
} from "@tanstack/react-query";

import { api } from "@/lib/api-client";

/** GET /api/admin/admin-xp/:userId: one staff member's XP and a page of events. */
export interface AdminXpDetail {
	events: AdminXpEventRow[];
	nextCursor?: string | null;
	summary: AdminXpSummary;
}

/** The team list; the owner's edits refresh it. */
export const TEAM_KEY = ["admin", "staff"] as const;

/** Every staff member with role and Team levels (GET /api/admin/staff). */
export function useTeam() {
	return useQuery({
		queryFn: () => api.get<TeamList>("/api/admin/staff"),
		queryKey: TEAM_KEY,
	});
}

/**
 * What every staff member did in the last `days` (GET
 * /api/admin/staff/activity, owners only). Under the team's key: a new or
 * removed member refreshes it too.
 */
export function useStaffActivity(days: StaffActivityDays) {
	return useQuery({
		placeholderData: keepPreviousData,
		queryFn: () =>
			api.get<StaffActivity>("/api/admin/staff/activity", { days }),
		queryKey: [...TEAM_KEY, "activity", days],
	});
}

/**
 * One staff member's summary and event history, loaded page by page
 * (the API pages with a cursor).
 */
export function useAdminXpDetail(userId: string) {
	return useInfiniteQuery({
		getNextPageParam: (last: AdminXpDetail) => last.nextCursor ?? undefined,
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) =>
			api.get<AdminXpDetail>(
				`/api/admin/admin-xp/${encodeURIComponent(userId)}`,
				{ cursor: pageParam }
			),
		queryKey: ["admin", "admin-xp", userId],
	});
}
