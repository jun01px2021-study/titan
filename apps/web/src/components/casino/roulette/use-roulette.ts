"use client";

import type {
	PlaceRouletteBetsInput,
	RouletteView,
} from "@hype/contracts/roulette";
import type { RouletteTable } from "@hype/contracts/roulette-rules";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useInvalidateMe } from "@/hooks/use-me";
import { prefersReducedMotion } from "@/lib/a11y";
import { api, errorMessage, isUnauthorized } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { ROULETTE_KEY } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";
import { toastSignedOut } from "@/lib/signed-out";
import { toast } from "@/lib/toast";

/** How long the wheel turns; the same as in roulette.css. */
const SPIN_MS = 5200;
/** The server ends a round at its time: a moment later the result is there. */
const RESULT_AFTER_MS = 400;
const ASK_AGAIN_MS = 1500;

const tableKey = (table: RouletteTable) =>
	[...ROULETTE_KEY, "table", table] as const;

export function useRouletteTable(
	table: RouletteTable,
	initial: RouletteView | null
) {
	const query = useQuery({
		placeholderData: initial?.table === table ? initial : undefined,
		queryFn: () => api.get<RouletteView>("/api/casino/roulette", { table }),
		queryKey: tableKey(table),
		refetchInterval: livePoll(3000),
		retry: false,
	});
	const { data, dataUpdatedAt, refetch } = query;
	// How far the server's clock is ahead of this browser's.
	const clockOffset =
		data && dataUpdatedAt > 0 ? Date.parse(data.now) - dataUpdatedAt : 0;
	const spinAt = data?.round.spinAt ?? null;
	// Ask for the result when the time is up, and again while an answer still
	// has the round that ended.
	useEffect(() => {
		if (spinAt === null || dataUpdatedAt === 0) {
			return;
		}
		const left = Date.parse(spinAt) - clockOffset - Date.now();
		const timer = setTimeout(
			() => refetch(),
			left > 0 ? left + RESULT_AFTER_MS : ASK_AGAIN_MS
		);
		return () => clearTimeout(timer);
	}, [clockOffset, dataUpdatedAt, refetch, spinAt]);
	return { clockOffset, query };
}

/** True once the time of the round that ends at `spinAt` is up. */
export function useBettingClosed(
	spinAt: string | null,
	clockOffset: number
): boolean {
	const [closed, setClosed] = useState<string | null>(null);
	useEffect(() => {
		if (spinAt === null) {
			return;
		}
		const left = Date.parse(spinAt) - clockOffset - Date.now();
		const timer = setTimeout(() => setClosed(spinAt), Math.max(0, left));
		return () => clearTimeout(timer);
	}, [clockOffset, spinAt]);
	return spinAt !== null && closed === spinAt;
}

/** One Idempotency-Key per slip: sending a slip again never pays twice. */
export function usePlaceBets(onPlaced: () => void) {
	const queryClient = useQueryClient();
	const invalidateMe = useInvalidateMe();
	const attempt = useAttemptKey();
	return useMutation({
		meta: { refreshed: true },
		mutationFn: (body: PlaceRouletteBetsInput) =>
			api.post<RouletteView>("/api/casino/roulette/bets", body, {
				idempotencyKey: attempt.keyFor(body),
			}),
		onError: (error) => {
			attempt.settle(error);
			if (isUnauthorized(error)) {
				toastSignedOut();
			} else {
				toast.error(errorMessage(error));
			}
			queryClient.invalidateQueries({ queryKey: ROULETTE_KEY });
			invalidateMe();
		},
		onSuccess: (view) => {
			attempt.reset();
			queryClient.setQueryData(tableKey(view.table), view);
			onPlaced();
			invalidateMe();
		},
	});
}

/** Reduced motion, low performance mode and the quiet look: no turning. */
const staysStill = (): boolean =>
	prefersReducedMotion() || document.documentElement.hasAttribute("data-quiet");

/**
 * The last round whose wheel has stopped on this screen. It follows `newest`,
 * the last round the server ended, once the wheel is done turning.
 */
export function useLanded(newest: number): number {
	const [landed, setLanded] = useState(newest);
	useEffect(() => {
		if (newest === landed) {
			return;
		}
		const timer = setTimeout(
			() => setLanded(newest),
			staysStill() ? 0 : SPIN_MS
		);
		return () => clearTimeout(timer);
	}, [landed, newest]);
	return landed;
}
