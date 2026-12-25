"use client";

import { msLeft } from "@hype/contracts/auction-rules";
import { Badge } from "@hype/ui/components/badge";
import { Button, buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { GavelIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { AuctionBrowser } from "./auction-browser";
import { myAuctions, myBids, outbidCount } from "./auction-list";
import { AuctionRows } from "./auction-rows";
import type { Auction } from "./types";
import { AUCTION_VIEW_LIST, AUCTION_VIEWS, type AuctionScope } from "./views";

const running = (auctions: Auction[], now: number) =>
	auctions.filter((a) => msLeft(a, now) > 0).length;

/**
 * The auction house: every running auction, and for a signed-in player
 * "My bids" and "My auctions", each a page of its own. The counts are the
 * running ones; "My bids" says how many need an answer.
 */
export function AuctionHouse({
	auctions,
	now,
	playerAuctions,
	scope,
	signedIn,
	hrefOf,
	onStart,
}: {
	/** Running auctions, plus the viewer's own recent ended ones. */
	auctions: Auction[];
	now: number;
	/** Players may put items up themselves; if not, only Titan does. */
	playerAuctions: boolean;
	scope: AuctionScope;
	signedIn: boolean;
	hrefOf: (auction: Auction) => Route;
	/** Opens "Start an auction". */
	onStart: () => void;
}) {
	const bids = myBids(auctions, now);
	const mine = myAuctions(auctions, now);
	const outbid = outbidCount(auctions, now);
	const views = AUCTION_VIEW_LIST.filter(
		(view) => playerAuctions || view !== "mine"
	);
	const badges: Record<AuctionScope, ReactNode> = {
		all: null,
		bids: (
			<Badge variant={outbid > 0 ? "destructive" : "secondary"}>
				{running(bids, now)}
				<span className="sr-only">
					{" "}
					running{outbid > 0 ? `, ${outbid} outbid` : ""}
				</span>
			</Badge>
		),
		mine: (
			<Badge variant="secondary">
				{running(mine, now)}
				<span className="sr-only"> running</span>
			</Badge>
		),
	};

	return (
		<div className="space-y-4">
			{signedIn ? (
				<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
					<nav
						aria-label="Lists"
						className="max-sm:page-bleed flex gap-2 max-sm:overflow-x-auto max-sm:py-1 sm:flex-wrap max-sm:[scrollbar-width:none]"
					>
						{views.map((view) => {
							const { label, path } = AUCTION_VIEWS[view];
							const here = view === scope;
							return (
								<Link
									aria-current={here ? "page" : undefined}
									className={cn(
										buttonVariants({
											size: "sm",
											variant: here ? "default" : "outline",
										})
									)}
									href={path}
									key={view}
									scroll={false}
								>
									{label}
									{badges[view]}
								</Link>
							);
						})}
					</nav>
					{playerAuctions ? (
						<Button onClick={onStart} size="sm" variant="outline">
							<GavelIcon data-icon="inline-start" />
							Start an auction
						</Button>
					) : null}
				</div>
			) : null}
			{scope === "all" ? (
				<AuctionBrowser
					auctions={auctions}
					hrefOf={hrefOf}
					now={now}
					playerAuctions={playerAuctions}
				/>
			) : null}
			{scope === "bids" ? (
				<AuctionRows
					aside={
						outbid > 0
							? `${outbid} outbid, your credits are back`
							: "Held bids come back when you are outbid"
					}
					auctions={bids}
					empty="You have not bid on anything yet. A bid is held from your balance until someone outbids you."
					hrefOf={hrefOf}
					id="my-bids"
					now={now}
					title="My bids"
				/>
			) : null}
			{scope === "mine" ? (
				<AuctionRows
					aside="Each running auction uses one shelf"
					auctions={mine}
					empty="You have no auctions. Start one from your inventory: it uses one shelf of your stall."
					hrefOf={hrefOf}
					id="my-auctions"
					now={now}
					title="My auctions"
				/>
			) : null}
		</div>
	);
}
