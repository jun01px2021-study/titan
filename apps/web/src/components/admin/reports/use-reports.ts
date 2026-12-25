"use client";

// Data of /admin/reports (#1629): the list's address-bar filters, its endless
// query, one report, and the staff writes. The markup lives in
// ./report-list.tsx, ./report-detail.tsx and ./report-editor.tsx.
import type {
	ReportCreateInput,
	ReportDetail,
	ReportListResponse,
	ReportUpdateInput,
} from "@hype/contracts/admin-reports";
import {
	keepPreviousData,
	useInfiniteQuery,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";

import { useReportWrite } from "@/components/admin/bug-reports/use-bug-reports";
import {
	type FilterMemory,
	useUrlFilters,
} from "@/components/admin/kit/use-url-filters";
import { nextPageParam, uniqueItems } from "@/components/site/infinite-list";
import { api } from "@/lib/api-client";

import {
	REPORT_FILTER_DEFAULTS,
	REPORTS_KEY,
	type ReportFilterKey,
	type ReportFilters,
	readReportFilters,
} from "./report-text";

const PATH = "/api/support/admin/reports";

export type SetReportFilters = (
	patch: Partial<Record<ReportFilterKey, string>>
) => void;

/** The list's filters (checked), their setter, and where they came from. */
export function useReportFilters(): [
	ReportFilters,
	SetReportFilters,
	FilterMemory,
] {
	const [raw, setFilters, memory] = useUrlFilters(REPORT_FILTER_DEFAULTS);
	return [readReportFilters(raw), setFilters, memory];
}

/** Every report that matches, a cursor page at a time. */
export function useReportList(filters: ReportFilters) {
	const query = useInfiniteQuery({
		getNextPageParam: (last: ReportListResponse) => nextPageParam(last),
		// nextPageParam reads cursor and numbered pages; this list sends cursors.
		initialPageParam: undefined as string | number | undefined,
		// The rows stay while a filter changes, until the new ones arrive.
		placeholderData: keepPreviousData,
		queryFn: ({ pageParam }) =>
			api.get<ReportListResponse>(PATH, {
				...filters,
				cursor: pageParam,
				sort: filters.sort === "newest" ? undefined : filters.sort,
			}),
		queryKey: [...REPORTS_KEY, "list", filters],
	});
	const items = uniqueItems(query.data?.pages, (row) => row.number);
	/** The player of the reporter filter, as the API names them. */
	const reporter = query.data?.pages[0]?.reporter ?? null;
	return { items, query, reporter };
}

const detailKey = (number: number) => [...REPORTS_KEY, "one", number] as const;

/** One report; `initial` is the copy the page loaded on the server. */
export function useReport(number: number, initial?: ReportDetail) {
	return useQuery({
		initialData: initial,
		queryFn: () => api.get<ReportDetail>(`${PATH}/${number}`),
		queryKey: detailKey(number),
	});
}

export const useCreateReport = (
	onDone: (created: { number: number }) => void
) =>
	useReportWrite(
		REPORTS_KEY,
		(input: ReportCreateInput, key) =>
			api.post<{ number: number }>(PATH, input, { idempotencyKey: key }),
		onDone
	);

export function useUpdateReport(number: number, onDone: () => void) {
	const client = useQueryClient();
	return useReportWrite(
		REPORTS_KEY,
		(input: ReportUpdateInput, key) =>
			api.patch<ReportDetail>(`${PATH}/${number}`, input, {
				idempotencyKey: key,
			}),
		(saved: ReportDetail) => {
			client.setQueryData(detailKey(number), saved);
			onDone();
		}
	);
}

export const useDeleteReport = (number: number, onDone: () => void) =>
	useReportWrite(
		REPORTS_KEY,
		(_: null, key) =>
			api.delete<{ ok: true }>(`${PATH}/${number}`, undefined, {
				idempotencyKey: key,
			}),
		onDone
	);
