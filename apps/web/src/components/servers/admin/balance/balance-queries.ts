"use client";

import type {
	BalanceChange,
	BalanceListDetail,
	BalanceListId,
	BalanceVersionPage,
} from "@hype/contracts/balance/lists";
import {
	infiniteQueryOptions,
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";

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
