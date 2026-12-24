"use client";

import type { BotDonation, BotDonations } from "@hype/contracts/bot-exchange";
import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { useQuery } from "@tanstack/react-query";
import { ExternalLinkIcon } from "lucide-react";
import { useState } from "react";

import { formatUsd } from "@/components/commerce/format";
import { RelativeTime } from "@/components/site/relative-time";
import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";

import {
	donationItems,
	type GiftSent,
	giftNotice,
	giftPollInterval,
} from "./view";

/** Why the link to give items is not there; null when it is. */
function whyNoLink(blocked: boolean, online: boolean, paused: boolean) {
	if (blocked) {
		return "Finish or cancel your open order first.";
	}
	if (paused) {
		return "Trades are paused right now. Please don't send any items.";
	}
	return online
		? null
		: "The bot is offline right now. Please try again later.";
}

/** Gifts listed on the card; the total counts all of them. */
const SHOWN = 5;

function DonationRow({ donation }: { donation: BotDonation }) {
	return (
		<li className="flex items-start justify-between gap-3 text-sm">
			<span className="min-w-0">
				<span className="block break-words">
					{donationItems(donation.items)}
				</span>
				<span className="text-muted-foreground text-xs">
					<RelativeTime date={donation.at} />
					{donation.reversed ? ", taken back on Steam" : ""}
				</span>
			</span>
			{donation.valueCents > 0 && !donation.reversed ? (
				<span className="shrink-0 text-muted-foreground tabular-nums">
					{formatUsd(donation.valueCents)}
				</span>
			) : null}
		</li>
	);
}

/**
 * Gifts to the same bot: an offer without an order code. The link is hidden
 * while the player has an order open, so a payment is never sent as a gift.
 */
export function DonateCard({
	blocked,
	online,
	paused,
	tradeUrl,
}: {
	blocked: boolean;
	online: boolean;
	/** Staff paused new trades. */
	paused: boolean;
	tradeUrl: string;
}) {
	const [sent, setSent] = useState<GiftSent | null>(null);
	const { data } = useQuery({
		queryFn: () => api.get<BotDonations>("/api/tradebot/donations"),
		queryKey: ["tradebot", "donations"],
		refetchInterval: livePoll<BotDonations>((found) =>
			giftPollInterval(found?.latest ?? null, sent, Date.now())
		),
		refetchIntervalInBackground: false,
	});
	const latest = data?.latest ?? null;
	const notice = giftNotice(latest, sent, Date.now());
	const closed = whyNoLink(blocked, online, paused);
	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle>Give items to Titan</CardTitle>
				<CardDescription>
					Want to support the servers? Send the same bot any TF2 items without
					an order code. It is a gift: nothing is added to your account.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				<p className="text-muted-foreground text-xs">
					After an order is cancelled or runs out, the bot takes no gifts from
					you for one hour, so a late payment is never kept as a gift.
				</p>
				<div aria-live="polite" role="status">
					{notice ? (
						<div className="rounded-lg bg-tint p-3 text-sm">
							<p
								className={
									notice.failed ? "font-medium text-destructive" : "font-medium"
								}
							>
								{notice.title}
							</p>
							<p className="text-muted-foreground">{notice.message}</p>
						</div>
					) : null}
				</div>
				{data?.items.length ? (
					<div className="space-y-2">
						<p className="font-medium text-sm">
							Your gifts
							{data.valueCents > 0
								? `, ${formatUsd(data.valueCents)} in total`
								: ""}
						</p>
						<ul className="space-y-2">
							{data.items.slice(0, SHOWN).map((donation) => (
								<DonationRow donation={donation} key={donation.id} />
							))}
						</ul>
					</div>
				) : null}
			</CardContent>
			<CardFooter>
				{closed ? (
					<p className="text-muted-foreground text-sm">{closed}</p>
				) : (
					<Button
						nativeButton={false}
						onClick={() =>
							setSent({ at: Date.now(), before: latest ? latest.id : null })
						}
						render={
							<a href={tradeUrl} rel="noopener noreferrer" target="_blank" />
						}
						variant="outline"
					>
						Give items on Steam
						<ExternalLinkIcon />
					</Button>
				)}
			</CardFooter>
		</Card>
	);
}
