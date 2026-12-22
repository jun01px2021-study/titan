"use client";

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";

import type { TradebotConfig } from "../types";

/** The bot's rates and whether it takes orders (GET /api/tradebot/config). */
export const useBotConfig = () =>
	useQuery({
		queryFn: () => api.get<TradebotConfig>("/api/tradebot/config"),
		queryKey: ["tradebot", "config"],
		// The bot goes on and off line.
		refetchInterval: livePoll(60_000),
		staleTime: 60_000,
	});
