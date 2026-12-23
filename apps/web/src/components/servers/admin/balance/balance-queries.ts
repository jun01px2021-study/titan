"use client";

import type {
	BalanceAttribute,
	BalanceChange,
	BalanceListDetail,
	BalanceListId,
	BalanceVersionPage,
} from "@hype/contracts/balance/lists";
import type { BalanceSuggestion } from "@hype/contracts/balance/suggestions";
import {
	infiniteQueryOptions,
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import { useRouter } from "next/navigation";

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

export function useSaveBalance(list: BalanceListId) {
	const { reload, saved } = useSaved(list);
	return useMutation({
		mutationFn: (body: {
			base: number;
			changes: readonly BalanceChange[];
			note: string;
		}) => api.post<BalanceListDetail>(balanceApi(list), body),
		onError: (error) => {
			toast.error(errorMessage(error, "Could not save the changes"));
			reload();
		},
		onSuccess: (next) =>
			saved(
				next,
				`Version ${next.version} is saved. Servers load it at their next map change.`
			),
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

/** Puts a voted change in the list; the page it is on is read again. */
export function useAcceptSuggestion(list: BalanceListId) {
	const router = useRouter();
	const { saved } = useSaved(list);
	return useMutation({
		mutationFn: ({
			id,
			...body
		}: {
			/** Left out: as voted. */
			attributes?: readonly BalanceAttribute[];
			base: number;
			id: string;
			note: string;
		}) => api.post<BalanceListDetail>(`${suggestionApi(id)}/accept`, body),
		onError: (error) => {
			toast.error(errorMessage(error, "Could not accept the change"));
			router.refresh();
		},
		onSuccess: (next) => {
			saved(
				next,
				`Accepted as version ${next.version}. Servers load it at their next map change.`
			);
			router.refresh();
		},
	});
}

export function useDeclineSuggestion(list: BalanceListId) {
	const router = useRouter();
	const { reload } = useSaved(list);
	return useMutation({
		mutationFn: ({ id, reason }: { id: string; reason: string }) =>
			api.post<BalanceSuggestion>(`${suggestionApi(id)}/decline`, { reason }),
		onError: (error) => {
			toast.error(errorMessage(error, "Could not decline the change"));
			router.refresh();
		},
		onSuccess: () => {
			toast.success("Declined. The player is told why.");
			reload();
			router.refresh();
		},
	});
}
