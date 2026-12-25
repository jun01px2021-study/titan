"use client";

import type { ContractsHub } from "@hype/contracts/contracts-hub";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { CONTRACTS_HUB_KEY } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";

/** The player's contracts, for a place that has no copy from the server. */
export const useContractsHub = (enabled = true) =>
	useQuery({
		enabled,
		queryFn: () => api.get<ContractsHub>("/api/progression/hub"),
		queryKey: CONTRACTS_HUB_KEY,
		refetchInterval: livePoll(60_000),
	});
