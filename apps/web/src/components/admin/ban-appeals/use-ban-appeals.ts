"use client";

// Data of /admin/ban-appeals (#1629): the list's filters, its endless query,
// one appeal, and the staff writes.
import {
	type AdminBanAppealDetail,
	type AdminBanAppealListResponse,
	BAN_APPEAL_DATE_FILTERS,
	BAN_APPEAL_STATUS_FILTERS,
	type BanAppealCreateInput,
	type BanAppealDateFilter,
	type BanAppealDecideInput,
	type BanAppealDecideResponse,
	type BanAppealOutcome,
	type BanAppealStatusFilter,
	type BanAppealUpdateInput,
} from "@hype/contracts/admin-ban-appeals";
import {
	keepPreviousData,
	type QueryClient,
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";

import { STAFF_QUEUES_KEY } from "@/components/admin/admin-sidebar";
import { BAN_REVIEWS_KEY } from "@/components/admin/ban-reviews/review-bits";
import {
	type FilterMemory,
	useUrlFilters,
} from "@/components/admin/kit/use-url-filters";
import { toastError } from "@/components/commerce/use-api-error";
import { nextPageParam, uniqueItems } from "@/components/site/infinite-list";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";

/** Query keys of the ban appeals: the lists and every appeal. */
export const BAN_APPEALS_KEY = ["admin", "ban-appeals"] as const;
const PATH = "/api/admin/ban-appeals";

/** Address-bar filters; defaults stay out of the address. */
const DEFAULTS = { date: "all", q: "", status: "all" };

export interface BanAppealFilters {
	date: BanAppealDateFilter;
	q: string;
	status: BanAppealStatusFilter;
}

export type SetBanAppealFilters = (
	patch: Partial<Record<keyof BanAppealFilters, string>>
) => void;

const pick = <T extends string>(value: string, values: readonly T[], or: T) =>
	values.find((v) => v === value) ?? or;

/** The list's filters, their setter, and what this browser remembers. */
export function useBanAppealFilters(): [
	BanAppealFilters,
	SetBanAppealFilters,
	FilterMemory,
] {
	const [raw, setFilters, memory] = useUrlFilters(DEFAULTS);
	const filters: BanAppealFilters = {
		date: pick(raw.date, BAN_APPEAL_DATE_FILTERS, "all"),
		q: raw.q.trim(),
		status: pick(raw.status, BAN_APPEAL_STATUS_FILTERS, "all"),
	};
	return [filters, setFilters, memory];
}

/** Filters that are on, for "Filters (2)" (the search is apart). */
export const activeFilters = (f: BanAppealFilters): number =>
	[f.date, f.status].filter((v) => v !== "all").length;

const orUndefined = (value: string) => (value === "all" ? undefined : value);

/** Every appeal that matches, newest first, a page at a time. */
export function useBanAppealList(filters: BanAppealFilters) {
	const query = useInfiniteQuery({
		getNextPageParam: (last: AdminBanAppealListResponse) => nextPageParam(last),
		// nextPageParam reads cursor and numbered pages; this list sends cursors.
		initialPageParam: undefined as string | number | undefined,
		// The rows stay while a filter changes, until the new ones arrive.
		placeholderData: keepPreviousData,
		queryFn: ({ pageParam }) =>
			api.get<AdminBanAppealListResponse>(PATH, {
				cursor: pageParam,
				date: orUndefined(filters.date),
				q: filters.q || undefined,
				status: orUndefined(filters.status),
			}),
		queryKey: [...BAN_APPEALS_KEY, "list", filters],
	});
	const items = uniqueItems(query.data?.pages, (row) => row.id);
	return { items, query };
}

/** One appeal; the lists, its own page and its staff vote share the copy. */
export const banAppealQuery = (number: number) => ({
	queryFn: () => api.get<AdminBanAppealDetail>(`${PATH}/${number}`),
	queryKey: [...BAN_APPEALS_KEY, "one", number],
});

/** One appeal; `initial` is the copy the page loaded on the server. */
export function useBanAppeal(initial: AdminBanAppealDetail) {
	return useQuery({ ...banAppealQuery(initial.number), initialData: initial });
}

/**
 * A staff write with an idempotency key per attempt and an error toast; the
 * list and the console's counts refetch after it.
 */
function useWrite<I, O>(
	send: (input: I, key: string) => Promise<O>,
	onDone: (out: O, client: QueryClient, input: I) => void
) {
	const client = useQueryClient();
	const attempt = useAttemptKey();
	return useMutation({
		mutationFn: (input: I) => send(input, attempt.keyFor(input)),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
			// Somebody else may have answered since it was read.
			client.invalidateQueries({ queryKey: BAN_APPEALS_KEY });
		},
		onSuccess: (out, input) => {
			attempt.reset();
			onDone(out, client, input);
			client.invalidateQueries({ queryKey: [...BAN_APPEALS_KEY, "list"] });
			client.invalidateQueries({ queryKey: STAFF_QUEUES_KEY });
		},
	});
}

/** A write that answers with the appeal as it is now. */
const useDetailWrite = <I>(
	send: (input: I, key: string) => Promise<AdminBanAppealDetail>,
	onDone: () => void
) =>
	useWrite(send, (saved, client) => {
		client.setQueryData(banAppealQuery(saved.number).queryKey, saved);
		onDone();
	});

export const useCreateBanAppeal = (
	onDone: (created: AdminBanAppealDetail) => void
) =>
	useWrite(
		(input: BanAppealCreateInput, key) =>
			api.post<AdminBanAppealDetail>(PATH, input, { idempotencyKey: key }),
		onDone
	);

export const useUpdateBanAppeal = (number: number, onDone: () => void) =>
	useDetailWrite(
		(input: BanAppealUpdateInput, key) =>
			api.patch<AdminBanAppealDetail>(`${PATH}/${number}`, input, {
				idempotencyKey: key,
			}),
		onDone
	);

export const useReplyToAppeal = (number: number, onDone: () => void) =>
	useDetailWrite(
		(input: { message: string }, key) =>
			api.post<AdminBanAppealDetail>(`${PATH}/${number}/replies`, input, {
				idempotencyKey: key,
			}),
		onDone
	);

export const useAddAppealNote = (number: number, onDone: () => void) =>
	useDetailWrite(
		(input: { text: string }, key) =>
			api.post<AdminBanAppealDetail>(`${PATH}/${number}/notes`, input, {
				idempotencyKey: key,
			}),
		onDone
	);

/** Accept, shorten or deny; the ban changes in the same step. */
export const useDecideBanAppeal = (
	number: number,
	onDone: (out: BanAppealDecideResponse, outcome: BanAppealOutcome) => void
) =>
	useWrite(
		(input: BanAppealDecideInput, key) =>
			api.post<BanAppealDecideResponse>(`${PATH}/${number}/decide`, input, {
				idempotencyKey: key,
			}),
		(out, client, { outcome }) => {
			client.setQueryData(banAppealQuery(number).queryKey, out.appeal);
			// A decision can open or end a staff vote.
			client.invalidateQueries({ queryKey: BAN_REVIEWS_KEY });
			onDone(out, outcome);
		}
	);

export const useDeleteBanAppeal = (number: number, onDone: () => void) =>
	useWrite(
		(input: { reason: string }, key) =>
			api.delete<{ ok: true }>(`${PATH}/${number}`, input, {
				idempotencyKey: key,
			}),
		onDone
	);
