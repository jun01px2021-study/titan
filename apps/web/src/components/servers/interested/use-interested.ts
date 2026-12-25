"use client";

import type {
	InterestedJoin,
	InterestedState,
} from "@hype/contracts/interested";
import { INTERESTED_MS } from "@hype/contracts/interested-limits";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { NOTIFICATIONS_KEY } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";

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

interface Interest {
	on: boolean;
	target: string;
}

/** The answer with the player in or out; the server's own names them. */
export const withInterest = (
	state: InterestedState,
	on: boolean
): InterestedState =>
	state.mine === on
		? state
		: {
				...state,
				count: Math.max(0, state.count + (on ? 1 : -1)),
				mine: on,
				until: on ? new Date(Date.now() + INTERESTED_MS).toISOString() : null,
			};

/** Says that the player is interested, or not any more. */
export function useSetInterested(target: string) {
	const queryClient = useQueryClient();
	return useInstantSave<Interest, InterestedState>({
		failed: ({ on }) =>
			on ? "You are not on the list" : "You are still on the list",
		refresh: () => {
			// Their notice is in the bell already when enough are interested.
			queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
			// Join shows with the tap, so it may have asked before the save.
			queryClient.invalidateQueries({ queryKey: joinKey(target) });
		},
		save: (interest) =>
			api.post<InterestedState>(
				interest.on ? INTERESTED_PATH : `${INTERESTED_PATH}/leave`,
				{ target: interest.target }
			),
		scope: ["interested", target],
		views: [
			instantView<InterestedState, Interest, InterestedState>({
				queryKey: stateKey(target),
				saved: (_state, _interest, answer) => answer,
				show: (state, { on }) => withInterest(state, on),
			}),
		],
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
