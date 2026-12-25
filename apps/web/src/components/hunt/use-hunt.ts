"use client";

import type {
	HuntAnswer,
	HuntClaimResult,
	HuntMine,
} from "@hype/contracts/hunt";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useInvalidateMe } from "@/hooks/use-me";
import { api, errorMessage, isUnauthorized } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { livePoll } from "@/lib/query-policy";
import { toastSignedOut } from "@/lib/signed-out";
import { toast } from "@/lib/toast";

import { HUNT_KEY, HUNT_STATE_KEY, readHunt } from "./use-hunt-menu";

/** The answer is kept for 5 s on the way here, so asking faster is no use. */
const POLL_MS = 10_000;
/** Between two hunts: the next one starts by itself. */
const NEXT_POLL_MS = 60_000;

/** The hunt that runs, else the last one that ended. */
export function useHunt(initial: HuntAnswer | null) {
	return useQuery({
		placeholderData: initial ?? undefined,
		queryFn: readHunt,
		queryKey: HUNT_STATE_KEY,
		refetchInterval: livePoll<HuntAnswer>((data) => {
			if (data?.hunt?.state === "running") {
				return POLL_MS;
			}
			return data?.next ? NEXT_POLL_MS : false;
		}),
	});
}

/** The cards this player holds now; only asked signed in, while a hunt runs. */
export function useHuntMine(hunt: number, enabled: boolean) {
	return useQuery({
		enabled,
		queryFn: () => api.get<HuntMine>("/api/hunt/mine"),
		queryKey: [...HUNT_KEY, "mine", hunt],
		refetchInterval: livePoll<HuntMine>(enabled ? POLL_MS : false),
	});
}

/** "I have all nine": takes the win. */
export function useHuntClaim(hunt: number) {
	const attempt = useAttemptKey();
	const refreshMe = useInvalidateMe();
	const queryClient = useQueryClient();
	const refresh = () => queryClient.invalidateQueries({ queryKey: HUNT_KEY });
	return useMutation({
		mutationFn: () => {
			const body = { hunt };
			return api.post<HuntClaimResult>("/api/hunt/claim", body, {
				idempotencyKey: attempt.keyFor(body),
			});
		},
		onError: (error) => {
			attempt.settle(error);
			if (isUnauthorized(error)) {
				toastSignedOut();
				return;
			}
			toast.error(errorMessage(error));
			// Somebody else was faster, or a card has left the inventory.
			refresh();
		},
		onSuccess: () => {
			attempt.reset();
			refreshMe();
			refresh();
			queryClient.invalidateQueries({ queryKey: ["inventory"] });
		},
	});
}
