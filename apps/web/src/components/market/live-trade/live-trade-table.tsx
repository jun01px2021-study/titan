"use client";

import type {
	LiveTrade,
	LiveTradeInventory,
} from "@hype/contracts/live-trades";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useNow } from "@/components/market/auctions/use-now";
import { api } from "@/lib/api-client";
import { LiveTradeView } from "./live-trade-view";
import { INVENTORY_KEY, LIVE_TRADES_API } from "./paths";
import { type LiveTradeSession, otherSeat } from "./types";
import { useInvitePlayer } from "./use-invites";
import { useLiveTrade } from "./use-live-trade";

/** One live trade (#535) with its data: the server decides, this shows it. */
export function LiveTradeTable({
	inventory: firstInventory,
	table: firstTable,
}: {
	inventory: LiveTradeInventory;
	table: LiveTrade;
}) {
	const { onAction, onSend, table } = useLiveTrade(firstTable);
	const now = useNow(table.now);
	const invite = useInvitePlayer();
	const { data: inventory } = useQuery({
		initialData: firstInventory,
		queryFn: () => api.get<LiveTradeInventory>(`${LIVE_TRADES_API}/inventory`),
		queryKey: INVENTORY_KEY,
		staleTime: 60_000,
	});
	const { balance, items: onTable, players, ref, taxPercent, you } = table;
	const session = useMemo<LiveTradeSession>(
		() => ({
			balance,
			inventory: inventory.items,
			items: Object.fromEntries(
				[...inventory.items, ...onTable].map((item) => [
					item.inventoryItemId,
					item,
				])
			),
			players,
			ref,
			taxPercent,
			you,
		}),
		[balance, inventory, onTable, players, ref, taxPercent, you]
	);
	return (
		<LiveTradeView
			messages={table.messages}
			now={now}
			onAction={onAction}
			onAgain={() => {
				if (!invite.isPending) {
					invite.mutate(players[otherSeat(you)].userId);
				}
			}}
			onSend={onSend}
			session={session}
			trade={table.trade}
		/>
	);
}
