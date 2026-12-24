"use client";

import type {
	InterestedJoin,
	InterestedState,
} from "@hype/contracts/interested";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/error-message";
import { NOTIFICATIONS_KEY } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

import { INTERESTED_POLL_MS } from "./interested-model";

const INTERESTED_PATH = "/api/servers/interested";
/** While a server gets ready or is full, Join can come back any moment. */
const WAITING_POLL_MS = 5000;

const stateKey = (target: string) => ["servers", "interested", target] as const;
const joinKey = (target: string) =>
	["servers", "interested-join", target] as const;

/** Who is interested in `target` (an `interestedKey`) right now (#1922). */
export const useInterested = (target: string) =>
	useQuery<InterestedState>({
		queryFn: () => api.get<InterestedState>(INTERESTED_PATH, { target }),
		queryKey: stateKey(target),
		refetchInterval: livePoll<InterestedState>(() => INTERESTED_POLL_MS),
		staleTime: WAITING_POLL_MS,
	});

/** Says that the player is interested, or not any more. */
export function useSetInterested(target: string) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (on: boolean) =>
			api.post<InterestedState>(
				on ? INTERESTED_PATH : `${INTERESTED_PATH}/leave`,
				{ target }
			),
		onError: (error) =>
			toast.error(errorMessage(error, "That did not work. Try again.")),
		onSuccess: async (state) => {
			// An answer on its way is older than the one a press brings.
			await queryClient.cancelQueries({ queryKey: stateKey(target) });
			queryClient.setQueryData(stateKey(target), state);
			// Their notice is in the bell already when enough are interested.
			await queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
		},
	});
}

/** Where the Join button goes right now. */
export const useInterestedJoin = (target: string) =>
	useQuery<InterestedJoin>({
		queryFn: () =>
			api.get<InterestedJoin>(`${INTERESTED_PATH}/join`, { target }),
		queryKey: joinKey(target),
		refetchInterval: livePoll<InterestedJoin>((data) =>
			data?.state === "starting" || data?.state === "full"
				? WAITING_POLL_MS
				: INTERESTED_POLL_MS
		),
		staleTime: WAITING_POLL_MS,
	});
