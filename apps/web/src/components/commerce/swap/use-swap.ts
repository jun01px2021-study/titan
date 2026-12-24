"use client";

// What the swap card knows (#1734): the pair in the address, what the site
// offers, the player's open trade, and the amount typed for each pair.

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { useIsMinor } from "@/components/age/use-minor";
import {
	orderWay,
	useSavedOrderWay,
} from "@/components/tradebot/panel/saved-order-way";
import { useBotConfig } from "@/components/tradebot/panel/use-bot-config";
import { useBotOrder } from "@/components/tradebot/panel/use-bot-order";
import { isOpen } from "@/components/tradebot/panel/view";
import type { KeyOrder } from "@/components/tradebot/types";
import { api } from "@/lib/api-client";

import { useDesk } from "../exchange/metal-desk";
import type { CommerceMeta, ExchangeOverview, PlusPage } from "../types";
import {
	DEFAULT_PAIR,
	findPair,
	isItemsForGems,
	isOffered,
	offeredPairs,
	type Pair,
	pairFromAddress,
	pairKey,
	swapHref,
} from "./pairs";
import { type SwapFacts, startAmount, swapQuote, tradeTerms } from "./quote";

/** The order on screen: an open one, or a finished one until it is dismissed. */
const shownOrder = (order: KeyOrder | null) =>
	order && (isOpen(order) || order.status === "fulfilled") ? order : null;

/** The rates of Steam trades and the player's one open order. */
function useTrades() {
	const config = useBotConfig();
	const bot = useBotOrder();
	const savedWay = useSavedOrderWay();
	// Orders that staff check: without a bot, or from before it.
	const desk = useDesk();
	const byBot = config.data?.mode === "bot";
	const failed =
		bot.error ??
		(config.data ? null : config.error) ??
		(byBot || desk.data ? null : desk.error);
	const shown = shownOrder(bot.order);
	const deskOrder = desk.data?.order ?? null;
	const orderPair =
		(shown && findPair(shown.give, shown.product)) ||
		(deskOrder && findPair("refined", deskOrder.want));
	return {
		bot,
		config: config.data,
		desk: desk.data,
		failed,
		loading:
			!failed && (bot.isPending || !config.data || !(byBot || desk.data)),
		/** The pair of the order on screen, or null without one. */
		orderPair,
		retry: () => {
			config.refetch();
			bot.refetch();
			desk.refetch();
		},
		/** Neither order is known yet. */
		settling: bot.isPending || desk.isPending,
		shown,
		terms: tradeTerms(config.data, desk.data),
		/** Who makes the Steam offer of the next order. */
		way: orderWay(savedWay, config.data?.botSendsOffers ?? false),
	};
}

export function useSwap(data: ExchangeOverview, meta: CommerceMeta) {
	const params = useSearchParams();
	// Card payments are 18+: hidden for a player who said they are under 18.
	const minor = useIsMinor();
	const trades = useTrades();
	const plus = useQuery({
		queryFn: () => api.get<PlusPage>("/api/commerce/plus"),
		queryKey: ["commerce", "plus"],
	});
	// Kept for each pair, also while the trade URL is saved.
	const [amounts, setAmounts] = useState<Record<string, string>>({});

	const { config, terms } = trades;
	const asked = pairFromAddress(params.get("pay"), params.get("get"));
	const kind = asked.pair?.kind;
	// An exchange the address asks for stays, with the reason it is closed.
	const offered = offeredPairs({
		cards: !minor && (meta.checkout.exchange || kind === "card"),
		keysForGems:
			(terms?.rates.maxKeys ?? 0) > 0 ||
			(asked.pair?.pay === "keys" && asked.pair.get === "gems"),
		trades:
			Boolean(meta.tradeUrl) || config?.mode !== "manual" || kind === "trade",
	});
	const wanted = asked.pair ?? trades.orderPair;
	const pair = wanted && isOffered(wanted, offered) ? wanted : DEFAULT_PAIR;

	const facts: SwapFacts = {
		cards: meta.checkout.exchange,
		gemCreditCents: meta.sellGemCreditCents,
		gems: data.wallets.gems,
		lifetime: Boolean(plus.data?.status?.lifetime),
		stock: data.stock,
		trade: terms,
	};
	const key = pairKey(pair);
	const raw = amounts[key] ?? startAmount(pair, facts);
	return {
		facts,
		firstTime: Boolean(plus.data?.status?.firstTimeOffer),
		/** The address asks for items that gems buy on Withdraw items. */
		itemsAsked: isItemsForGems(params.get("pay"), params.get("get")),
		/** Why the address shows another exchange than it asks for. */
		note: asked.note,
		offered,
		pair,
		quote: swapQuote(pair, raw, facts),
		raw,
		setPair: (next: Pair) =>
			window.history.replaceState(null, "", swapHref(next)),
		setRaw: (next: string) => setAmounts((all) => ({ ...all, [key]: next })),
		/** Without a pair in the address the open order picks it. */
		settling: !asked.pair && trades.settling,
		trades,
	};
}
export type Swap = ReturnType<typeof useSwap>;
