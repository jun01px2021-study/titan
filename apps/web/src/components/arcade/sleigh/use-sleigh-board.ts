"use client";

import type { SleighLeaderboard } from "@hype/contracts/sleigh";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { livePoll } from "@/lib/query-policy";
import { fetchBoard, SLEIGH_BOARD_KEY } from "./sleigh-api";

/** The leaderboards of a December (null: the latest), read once a minute while
 * the page is open. */
export function useSleighBoard(year: number | null) {
	return useQuery<SleighLeaderboard>({
		placeholderData: keepPreviousData,
		queryFn: () => fetchBoard(year),
		queryKey: [...SLEIGH_BOARD_KEY, year],
		refetchInterval: livePoll(60_000),
		staleTime: 30_000,
	});
}
