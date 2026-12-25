"use client";

import type {
	BalanceAttribute,
	BalanceChange,
	BalanceListDetail,
	BalanceListId,
	BalanceVersionPage,
} from "@hype/contracts/balance/lists";
import type { BalanceResults } from "@hype/contracts/balance/results";
import type { BalanceSuggestion } from "@hype/contracts/balance/suggestions";
import {
	infiniteQueryOptions,
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { STAFF_QUEUES_KEY } from "@/components/admin/admin-sidebar";
import { WORKSHOP_REVIEWS_KEY } from "@/components/admin/workshop-reviews/review-bits";
import { workshopReviewHref } from "@/components/admin/workshop-reviews/workshop-reviews-nav";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

const balanceApi = (list: BalanceListId) =>
	`/api/servers/admin/balance/${list}`;
const balanceKey = (list: BalanceListId) =>
	["servers", "admin", "balance", list] as const;

export const balanceListQuery = (list: BalanceListId) =>
	queryOptions({
		queryFn: () => api.get<BalanceListDetail>(balanceApi(list)),
		queryKey: [...balanceKey(list), "live"],
	});

export const balanceVersionsQuery = (list: BalanceListId) =>
	infiniteQueryOptions({
		getNextPageParam: (page: BalanceVersionPage) => page.next ?? undefined,
		initialPageParam: 0,
		queryFn: ({ pageParam }) =>
			api.get<BalanceVersionPage>(
				`${balanceApi(list)}/versions`,
				pageParam ? { before: pageParam } : undefined
			),
		queryKey: [...balanceKey(list), "versions"],
	});

/** The MvM runs on each version of the list. */
export const balanceResultsQuery = (list: BalanceListId) =>
	queryOptions({
		queryFn: () => api.get<BalanceResults>(`${balanceApi(list)}/results`),
		queryKey: [...balanceKey(list), "results"],
	});

/** After a save: the list as the answer has it, the versions from the server. */
function useSaved(list: BalanceListId) {
	const queryClient = useQueryClient();
	const reload = () =>
		queryClient
			.invalidateQueries({ queryKey: balanceKey(list) })
			.catch(() => undefined);
	return {
		reload,
		saved: (next: BalanceListDetail, text: string) => {
			queryClient.setQueryData(balanceListQuery(list).queryKey, next);
			toast.success(text);
			reload();
		},
	};
}

/** Says that staff vote on a change now, and reloads the staff votes. */
function useVoteStarted() {
	const queryClient = useQueryClient();
	return (text: string) => {
		for (const queryKey of [WORKSHOP_REVIEWS_KEY, STAFF_QUEUES_KEY]) {
			queryClient.invalidateQueries({ queryKey }).catch(() => undefined);
		}
		toast.success(text);
	};
}

/** Puts a draft to the staff vote; the list changes when they accept it. */
export function useProposeBalance(list: BalanceListId) {
	const router = useRouter();
	const { reload } = useSaved(list);
	const started = useVoteStarted();
	return useMutation({
		mutationFn: (body: {
			base: number;
			changes: readonly BalanceChange[];
			note: string;
		}) => api.post<{ reviewId: string }>(balanceApi(list), body),
		onError: (error) => {
			toast.error(errorMessage(error, "Could not start the vote"));
			reload();
		},
		onSuccess: ({ reviewId }) => {
			started("Staff vote on this change now");
			router.push(workshopReviewHref(reviewId));
		},
	});
}

export function useRollBack(list: BalanceListId) {
	const { reload, saved } = useSaved(list);
	return useMutation({
		mutationFn: (body: { base: number; to: number }) =>
			api.post<BalanceListDetail>(`${balanceApi(list)}/rollback`, body),
		onError: (error) => {
			toast.error(errorMessage(error, "Could not roll back"));
			reload();
		},
		onSuccess: (next, { to }) =>
			saved(
				next,
				`Rolled back to ${to === 0 ? "the config file" : `version ${to}`}. Servers load it at their next map change.`
			),
	});
}

const suggestionApi = (id: string) =>
	`/api/servers/admin/balance/suggestions/${id}`;

/** Other values for a change players voted for; staff vote on them again. */
export function useProposeValues() {
	const router = useRouter();
	const started = useVoteStarted();
	return useMutation({
		mutationFn: ({
			id,
			...body
		}: {
			attributes: readonly BalanceAttribute[];
			base: number;
			id: string;
			note: string;
		}) => api.put<{ reviewId: string }>(`${suggestionApi(id)}/proposal`, body),
		onError: (error) => {
			toast.error(errorMessage(error, "Could not set the new values"));
			router.refresh();
		},
		// The vote is on the card the values were changed from.
		onSuccess: () => started("Staff vote on the new values now"),
	});
}

/** Takes one off the player vote. A passed one is for the staff vote. */
export function useDeclineSuggestion(list: BalanceListId) {
	const router = useRouter();
	const { reload } = useSaved(list);
	return useMutation({
		mutationFn: ({ id, reason }: { id: string; reason: string }) =>
			api.post<BalanceSuggestion>(`${suggestionApi(id)}/decline`, { reason }),
		onError: (error) => {
			toast.error(errorMessage(error, "Could not take it off the vote"));
			router.refresh();
		},
		onSuccess: () => {
			toast.success("Taken off the vote. The player is told why.");
			reload();
			router.refresh();
		},
	});
}
