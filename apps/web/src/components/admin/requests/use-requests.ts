"use client";

// Data of the request lists (#1629): Titanium requests and server orders have
// the same filters, rows and paging; ./request-list.tsx draws both.
import {
	BUG_REPORT_SORTS,
	BUG_REPORT_STATUSES,
} from "@hype/contracts/bug-reports";
import {
	SERVER_ORDERS_PATH,
	type SectionListResponse,
	TITANIUM_REQUESTS_PATH,
} from "@hype/contracts/support-sections";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";

import { useUrlFilters } from "@/components/admin/kit/use-url-filters";
import { nextPageParam, uniqueItems } from "@/components/site/infinite-list";
import { api } from "@/lib/api-client";

/** What differs between the lists. */
export const REQUEST_SECTIONS = {
	orders: {
		api: "/api/support/admin/server-orders",
		empty: "Orders of sponsored and startup servers show up here.",
		noun: "orders",
		one: "order",
		path: SERVER_ORDERS_PATH,
	},
	titanium: {
		api: "/api/support/admin/titanium-requests",
		empty: "Players ask for a Titanium item with a new ticket.",
		noun: "requests",
		one: "request",
		path: TITANIUM_REQUESTS_PATH,
	},
} as const;
export type RequestSection = keyof typeof REQUEST_SECTIONS;

/** The list's filters as the address keeps them. */
const DEFAULTS = { q: "", sort: "newest", status: "open" };

export type SetRequestFilters = (
	patch: Partial<Record<keyof typeof DEFAULTS, string>>
) => void;

/** The address's filters, checked: unknown values fall back to the default. */
const readFilters = (raw: Record<keyof typeof DEFAULTS, string>) => ({
	q: raw.q.trim() || undefined,
	sort: BUG_REPORT_SORTS.find((v) => v === raw.sort) ?? "newest",
	status: BUG_REPORT_STATUSES.find((v) => v === raw.status) ?? "open",
});
export type RequestFilters = ReturnType<typeof readFilters>;

export function useRequestFilters(): [RequestFilters, SetRequestFilters] {
	const [raw, setFilters] = useUrlFilters(DEFAULTS);
	return [readFilters(raw), setFilters];
}

/** Every request that matches, a cursor page at a time. */
export function useRequestList(
	section: RequestSection,
	filters: RequestFilters
) {
	const query = useInfiniteQuery({
		getNextPageParam: (last: SectionListResponse) => nextPageParam(last),
		// nextPageParam reads cursor and numbered pages; this list sends cursors.
		initialPageParam: undefined as string | number | undefined,
		// The rows stay while a filter changes, until the new ones arrive.
		placeholderData: keepPreviousData,
		queryFn: ({ pageParam }) =>
			api.get<SectionListResponse>(REQUEST_SECTIONS[section].api, {
				...filters,
				cursor: pageParam,
			}),
		queryKey: ["admin", "requests", section, filters],
	});
	return { items: uniqueItems(query.data?.pages, (row) => row.number), query };
}
