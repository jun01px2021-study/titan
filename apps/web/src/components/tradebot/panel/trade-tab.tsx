"use client";

import type { BotProduct } from "@hype/contracts/bot-exchange";
import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { PauseCircleIcon } from "lucide-react";

import {
	ManualTrade,
	useDesk,
	WaitingOrder,
} from "@/components/commerce/exchange/manual-trade";
import type { PlusPage } from "@/components/commerce/types";
import { QueryError } from "@/components/site/query-state";
import { api } from "@/lib/api-client";

import type { KeyOrder } from "../types";
import { DonateCard } from "./donate-card";
import { OrderCard } from "./order-card";
import { TradeHoldNotice } from "./trade-hold";
import { TradePicker } from "./trade-picker";
import { useBotConfig } from "./use-bot-config";
import { useBotOrder } from "./use-bot-order";
import { isOpen } from "./view";

/** The bot takes no orders: say so, and that nothing should be sent. */
function BotOffline() {
	return (
		<Alert>
			<PauseCircleIcon />
			<AlertTitle>The trade bot is offline</AlertTitle>
			<AlertDescription>
				Please try again later. Do not send items to any account until this page
				shows your order code.
			</AlertDescription>
		</Alert>
	);
}

/** The order on screen: an open one, or a finished one until it is dismissed. */
const shownOrder = (order: KeyOrder | null) =>
	order && (isOpen(order) || order.status === "fulfilled") ? order : null;

/**
 * "Pay by trade" on /bank: gems, credits and Titan+ for keys or Refined
 * Metal. The trade bot does it when it is set up; until then staff check the
 * trades by hand. An open bot order always stays on screen.
 */
export function TradeTab({ want }: { want: BotProduct }) {
	const config = useBotConfig();
	const {
		askOffer,
		cancel,
		create,
		dismiss,
		error,
		isPending,
		order,
		refetch,
	} = useBotOrder();
	// An order from before the bot: staff still check that trade by hand.
	const desk = useDesk();
	const plus = useQuery({
		queryFn: () => api.get<PlusPage>("/api/commerce/plus"),
		queryKey: ["commerce", "plus"],
	});

	const failed = config.data ? error : (config.error ?? error);
	if (failed) {
		// Never a trade link without knowing the player's order.
		return (
			<QueryError
				error={failed}
				onRetry={() => {
					config.refetch();
					refetch();
				}}
				title="Couldn't load trades"
			/>
		);
	}
	if (isPending || !config.data) {
		return <Skeleton className="h-96 w-full rounded-xl" />;
	}

	const { botOnline, botSendsOffers, mode, tradeUrl } = config.data;
	const shown = shownOrder(order);
	if (mode !== "bot" && !shown) {
		return <ManualTrade keys={mode === "manual"} keysFirst={want === "plus"} />;
	}

	const online = mode === "bot" && botOnline;
	const status = plus.data?.status;
	return (
		<div className="space-y-4">
			{desk.data ? <WaitingOrder desk={desk.data} /> : null}
			{!shown && online ? <TradeHoldNotice /> : null}
			<div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
				{shown ? (
					<OrderCard
						asking={askOffer.isPending}
						botSendsOffers={online && botSendsOffers}
						cancelling={cancel.isPending}
						onAskOffer={() => askOffer.mutate(shown.id)}
						onCancel={() => cancel.mutate(shown.id)}
						onDone={() => dismiss(shown.id)}
						order={shown}
						paused={!online}
					/>
				) : null}
				{!shown && online ? (
					<TradePicker
						config={config.data}
						creating={create.isPending}
						firstTimeOffer={Boolean(status?.firstTimeOffer)}
						initialWant={want}
						last={order}
						lifetime={Boolean(status?.lifetime)}
						onStart={(request) => create.mutate(request)}
					/>
				) : null}
				{shown || online ? null : <BotOffline />}
				<DonateCard
					blocked={Boolean((shown && isOpen(shown)) || desk.data?.order)}
					online={online}
					tradeUrl={tradeUrl}
				/>
			</div>
		</div>
	);
}
