"use client";

// The parts of the order window for the trade offer the bot sends by itself.

import type { BotBackpack } from "@hype/contracts/bot-exchange";
import type { BotItem } from "@hype/contracts/bot-exchange-limits";
import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { Button } from "@hype/ui/components/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@hype/ui/components/collapsible";
import { useQuery } from "@tanstack/react-query";
import { ChevronDownIcon, TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";

import { CopyButton } from "@/components/core/copy-button";
import { SteamTradeUrlForm } from "@/components/core/steam-trade-url-form";
import { useSettings } from "@/components/core/use-settings";
import { api } from "@/lib/api-client";

import { backpackNotice } from "./bot-offer-view";

/** The server asks Steam again after a minute, for a private one after 10 seconds. */
const BACKPACK_FRESH_MS = 10_000;

/** Said before an order: the backpack is private, or the items are not in it. */
export function BackpackNotice({
	count,
	give,
}: {
	count: number;
	give: BotItem;
}) {
	const { data } = useQuery({
		queryFn: () => api.get<{ backpack: BotBackpack }>("/api/tradebot/backpack"),
		queryKey: ["tradebot", "backpack"],
		retry: false,
		staleTime: BACKPACK_FRESH_MS,
	});
	const notice = backpackNotice(data?.backpack, give, count);
	return notice ? (
		<Alert>
			<TriangleAlertIcon />
			<AlertTitle>{notice.title}</AlertTitle>
			<AlertDescription>{notice.message}</AlertDescription>
		</Alert>
	) : null;
}

/** The number Steam gave the offer, to compare with the one on Steam. */
export function OfferNumber({ offerId }: { offerId: string }) {
	return (
		<div className="flex items-center gap-2 rounded-lg bg-tint px-3 py-2">
			<p className="flex-1 text-sm">
				Trade offer{" "}
				<span className="font-semibold tabular-nums">{offerId}</span>
			</p>
			<CopyButton label="Copy trade offer number" value={offerId} />
		</div>
	);
}

/** The saved trade link, to correct it here. The Bank asks for a missing one itself. */
export function TradeLinkField() {
	const { data } = useSettings();
	const saved = data?.privacy.tradeUrl;
	return saved ? <SteamTradeUrlForm key={saved} saved={saved} /> : null;
}

/** The way without the bot's offer: the order code. */
export function SendItYourself({
	children,
	open,
}: {
	children: ReactNode;
	open: boolean;
}) {
	return (
		<Collapsible defaultOpen={open}>
			<CollapsibleTrigger
				render={<Button className="group" size="sm" variant="ghost" />}
			>
				Send it yourself
				<ChevronDownIcon className="transition-transform group-data-[panel-open]:rotate-180 motion-reduce:transition-none" />
			</CollapsibleTrigger>
			<CollapsibleContent>
				<div className="space-y-4 pt-2">{children}</div>
			</CollapsibleContent>
		</Collapsible>
	);
}
