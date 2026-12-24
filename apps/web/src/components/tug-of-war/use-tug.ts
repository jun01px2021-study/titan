"use client";

import type { TugPickInput, TugState } from "@hype/contracts/tug-of-war";
import {
	TUG_POLL_SECONDS,
	TUG_SIDE_NAMES,
} from "@hype/contracts/tug-of-war-rules";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toastError } from "@/components/commerce/use-api-error";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

const TUG_PATH = "/api/tug-of-war";
const TUG_KEY = ["tug-of-war"] as const;
/** While nothing is on, or it is over. */
const QUIET_POLL_MS = 5 * 60_000;

/** The rope, both sides and the viewer's own side. */
export const useTug = (initial: TugState | null) =>
	useQuery({
		initialData: initial ?? undefined,
		queryFn: () => api.get<TugState>(TUG_PATH),
		queryKey: TUG_KEY,
		refetchInterval: livePoll<TugState>((state) =>
			state?.event && state.event.phase !== "ended"
				? TUG_POLL_SECONDS * 1000
				: QUIET_POLL_MS
		),
	});

/** Picks a side, once per event. */
export function usePickSide() {
	const queryClient = useQueryClient();
	const attempt = useAttemptKey();
	return useMutation({
		mutationFn: (input: TugPickInput) =>
			api.post<TugState>(`${TUG_PATH}/side`, input, {
				idempotencyKey: attempt.keyFor(input),
			}),
		onError: async (error) => {
			attempt.settle(error);
			toastError(error);
			// Picked in another tab, or over in the meantime.
			await queryClient.invalidateQueries({ queryKey: TUG_KEY });
		},
		onSuccess: async (state, { side }) => {
			attempt.reset();
			// An answer on its way is older than this one.
			await queryClient.cancelQueries({ queryKey: TUG_KEY });
			queryClient.setQueryData(TUG_KEY, state);
			toast.success(`You play for ${TUG_SIDE_NAMES[side]}.`);
		},
	});
}
