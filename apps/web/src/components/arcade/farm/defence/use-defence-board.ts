"use client";

import type { DefenceLeaderboard } from "@hype/contracts/farm-defence";
import { useQuery } from "@tanstack/react-query";

import { livePoll } from "@/lib/query-policy";

import { DEFENCE_BOARD_KEY, fetchBoard } from "./defence-api";

/** The Farm defence leaderboard, read once a minute while the page is open. */
export function useDefenceBoard() {
	return useQuery<DefenceLeaderboard>({
		queryFn: fetchBoard,
		queryKey: DEFENCE_BOARD_KEY,
		refetchInterval: livePoll(60_000),
		staleTime: 30_000,
	});
}
