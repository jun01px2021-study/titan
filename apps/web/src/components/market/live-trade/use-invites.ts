"use client";

import type {
	LiveTradeCreated,
	LiveTradeStatus,
} from "@hype/contracts/live-trades";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMarketAction } from "@/components/market/use-market-action";
import { api } from "@/lib/api-client";
import { LIVE_TRADE_STATUS_KEY } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";
import { LIVE_TRADES_API, liveTradePath } from "./paths";

/** The viewer's own table and the invites that wait for their answer. */
export function useLiveTradeStatus() {
	return useQuery({
		queryFn: () => api.get<LiveTradeStatus>(LIVE_TRADES_API),
		queryKey: LIVE_TRADE_STATUS_KEY,
		refetchInterval: livePoll(10_000),
	});
}

/** Invites a player (name, SteamID or trade URL) and opens the table. */
export function useInvitePlayer() {
	const router = useRouter();
	return useMarketAction(
		(player: string, attempt) =>
			api.post<LiveTradeCreated>(LIVE_TRADES_API, { player }, attempt),
		{ onSuccess: ({ id }) => router.push(liveTradePath(id)) }
	);
}

/** Answers an invite; accepting opens the table. */
export function useAnswerInvite() {
	const router = useRouter();
	return useMarketAction(
		({ answer, id }: { answer: "accept" | "decline"; id: string }, attempt) =>
			api.post(`${LIVE_TRADES_API}/${id}/actions`, { type: answer }, attempt),
		{
			onSuccess: (_, { answer, id }) => {
				if (answer === "accept") {
					router.push(liveTradePath(id));
				}
			},
		}
	);
}
