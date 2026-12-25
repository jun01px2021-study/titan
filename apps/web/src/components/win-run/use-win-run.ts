"use client";

import { winRunPaidText } from "@hype/contracts/win-run";
import type { WinRunEnded, WinRunSummary } from "@hype/contracts/win-run-api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toastError } from "@/components/commerce/use-api-error";
import { api } from "@/lib/api-client";
import { useAttemptKeys } from "@/lib/attempt-keys";
import { ECONOMY_QUERY_KEYS, livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

const WIN_RUN_KEY = ["win-run"] as const;

/** The player's run, read again each half minute: its games end on servers. */
export const useWinRun = () =>
	useQuery({
		queryFn: () => api.get<WinRunSummary>("/api/win-run"),
		queryKey: WIN_RUN_KEY,
		refetchInterval: livePoll<WinRunSummary>((data) =>
			data?.run ? 30_000 : false
		),
	});

export function useStartWinRun() {
	const queryClient = useQueryClient();
	const attempts = useAttemptKeys();
	return useMutation({
		mutationFn: () =>
			api.post<WinRunSummary>("/api/win-run", undefined, {
				idempotencyKey: attempts.keyFor("start"),
			}),
		onError: (error) => {
			attempts.settle("start", error);
			toastError(error);
			// Started in the game or another tab: show what is true now.
			queryClient.invalidateQueries({ queryKey: WIN_RUN_KEY });
		},
		onSuccess: (summary) => {
			attempts.done("start");
			queryClient.setQueryData(WIN_RUN_KEY, summary);
			toast.success("Your win run started", {
				description: "Games that begin from now on count.",
			});
		},
	});
}

export function useEndWinRun() {
	const queryClient = useQueryClient();
	const attempts = useAttemptKeys();
	return useMutation({
		mutationFn: (id: string) =>
			api.post<WinRunEnded>(`/api/win-run/${id}/end`, undefined, {
				idempotencyKey: attempts.keyFor("end", id),
			}),
		onError: (error) => {
			attempts.settle("end", error);
			toastError(error);
			queryClient.invalidateQueries({ queryKey: WIN_RUN_KEY });
		},
		onSuccess: ({ ended, summary }) => {
			attempts.done("end");
			queryClient.setQueryData(WIN_RUN_KEY, summary);
			for (const queryKey of ended.paid ? ECONOMY_QUERY_KEYS : []) {
				queryClient.invalidateQueries({ queryKey });
			}
			toast.success("Your win run is over", {
				description: winRunPaidText(ended.paid),
			});
		},
	});
}
