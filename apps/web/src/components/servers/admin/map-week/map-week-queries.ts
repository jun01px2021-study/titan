"use client";

import type { StaffMapWeek } from "@hype/contracts/staff-map-week";
import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";

import { api, errorMessage } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

const MAP_WEEK_API = "/api/servers/admin/map-week";
/** The pools change on their own, some minutes after a change here. */
const POLL_MS = 60_000;

export const mapWeekQuery = queryOptions({
	queryFn: () => api.get<StaffMapWeek>(MAP_WEEK_API),
	queryKey: ["servers", "admin", "map-week"],
	refetchInterval: livePoll(POLL_MS),
});

/** A change of the page: `path` is "list", "live" or "weeks/<Monday>". */
export interface MapWeekChange {
	body: { live: boolean } | { map: string | null } | { maps: string[] };
	/** What the toast says once it is saved. */
	done: string;
	path: string;
}

/** Saves one change and shows the answer on the whole page. */
export function useMapWeekChange(onSaved?: (saved: StaffMapWeek) => void) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ body, path }: MapWeekChange) =>
			api.put<StaffMapWeek>(`${MAP_WEEK_API}/${path}`, body),
		onError: (error) => toast.error(errorMessage(error, "Could not save this")),
		onSuccess: (saved, { done }) => {
			queryClient.setQueryData(mapWeekQuery.queryKey, saved);
			toast.success(done);
			onSaved?.(saved);
		},
	});
}
