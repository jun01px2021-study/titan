"use client";

import {
	holdForBid,
	nextMinBid,
	type ViewerState,
} from "@hype/contracts/auction-rules";
import { plainText } from "@hype/contracts/colour-codes";
import { Button, buttonVariants } from "@hype/ui/components/button";
import type { Route } from "next";
import Link from "next/link";
import { GetCurrencyButton } from "@/components/commerce/swap/get-currency-button";
import { ConfirmButton } from "@/components/core/confirm-button";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { Credits } from "@/components/core/num";
import { GotItems } from "@/components/inventory/got-items";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { formatCredits } from "@/lib/format";

import { isHouse } from "./auction-list";
import type { Auction, MarketViewer } from "./types";
import { auctionHref, bidKeep } from "./views";

const BID_LABEL: Partial<Record<ViewerState, string>> = {
	leading: "Raise your bid",
	outbid: "Bid again",
	watching: "Place bid",
};

export interface AuctionHandlers {
	/** Where "Back to auctions" goes. */
	backHref: Route;
	/** Opens the bid dialog. */
	onBid: () => void;
	/** Buys at the buyout price (already confirmed). */
	onBuyout: () => void;
	/** Cancels the viewer's own auction (already confirmed). */
	onCancel: () => void;
	pending: boolean;
}

/**
 * The buttons of the auction page for the viewer's state. Signed out: the
 * Steam sign-in, back to this auction. Own auction: cancel, while nobody has
 * bid; one that staff put up for Titan: the way to the staff page. Bidders: bid
 * and, with a buyout price, buy now. After the end: where to go next.
 */
export function AuctionActions({
	auction,
	state,
	viewer,
	backHref,
	onBid,
	onBuyout,
	onCancel,
	pending,
}: AuctionHandlers & {
	auction: Auction;
	state: ViewerState;
	viewer: MarketViewer | null;
}) {
	const name = `${auction.item.quality} ${plainText(auction.item.name)}`;
	const bidLabel = BID_LABEL[state];

	if (state === "guest") {
		return (
			<SteamSignInButton
				callbackURL={auctionHref(auction.id)}
				label="Sign in to bid"
				size="default"
			/>
		);
	}
	if (state === "seller" && isHouse(auction)) {
		return (
			<p className="max-w-64 text-muted-foreground text-xs">
				You put this up for Titan, so you cannot bid on it. Cancel it on the{" "}
				<Link
					className="underline underline-offset-4"
					href="/admin/commerce/auctions"
				>
					staff page
				</Link>
				.
			</p>
		);
	}
	if (state === "seller") {
		return auction.bidCount === 0 ? (
			<ConfirmButton
				busy={pending}
				confirmLabel="Cancel auction"
				description="The item goes back to your inventory and its shelf is free again. No fee."
				destructive
				onConfirm={onCancel}
				size="default"
				title={`Cancel the auction of ${name}?`}
			>
				Cancel auction
			</ConfirmButton>
		) : (
			<p className="max-w-64 text-muted-foreground text-xs">
				You cannot bid on your own auction, and an auction with bids cannot be
				cancelled.
			</p>
		);
	}
	if (!(viewer && bidLabel)) {
		return (
			<>
				{state === "won" ? (
					<GotItems items={[{ itemId: auction.item.id }]} />
				) : null}
				<Link
					className={buttonVariants({ variant: "outline" })}
					href={backHref}
				>
					Back to auctions
				</Link>
			</>
		);
	}
	return (
		<BidderActions
			auction={auction}
			bidLabel={bidLabel}
			leading={state === "leading"}
			onBid={onBid}
			onBuyout={onBuyout}
			pending={pending}
			viewer={viewer}
		/>
	);
}

/** What the viewer has and still needs, for the next bid and for buying now. */
function ShortNotes({
	bidShort,
	buyoutCost,
	credits,
}: {
	bidShort: number;
	buyoutCost: number;
	credits: number;
}) {
	return (
		<>
			{bidShort > 0 ? (
				<p className="basis-full text-muted-foreground text-xs">
					You have <Credits cents={credits} />. You need{" "}
					<Credits cents={bidShort} /> more for the next bid.
				</p>
			) : null}
			{buyoutCost > credits ? (
				<p className="basis-full text-muted-foreground text-xs">
					Buying now takes <Credits cents={buyoutCost} />. You have{" "}
					<Credits cents={credits} />.
				</p>
			) : null}
		</>
	);
}

/** Bid and, with a buyout price, buy now. Short of credits: get them (#2057). */
function BidderActions({
	auction,
	bidLabel,
	leading,
	viewer,
	onBid,
	onBuyout,
	pending,
}: Pick<AuctionHandlers, "onBid" | "onBuyout" | "pending"> & {
	auction: Auction;
	bidLabel: string;
	leading: boolean;
	viewer: MarketViewer;
}) {
	const min = nextMinBid(auction);
	const name = `${auction.item.quality} ${plainText(auction.item.name)}`;
	const short = holdForBid(min, auction.viewer) - viewer.credits;
	const { buyout } = auction;
	const buyoutCost = buyout === null ? 0 : holdForBid(buyout, auction.viewer);
	// Once the next bid would reach the buyout, buying is the only bid left.
	const onlyBuyout = buyout !== null && min >= buyout;
	const bidShort = onlyBuyout ? 0 : short;
	const buyoutShort = buyoutCost - viewer.credits;
	return (
		<>
			{bidShort > 0 ? (
				<GetCurrencyButton
					amount={bidShort}
					back={auctionHref(auction.id)}
					className="max-sm:flex-1"
					currency="credits"
					keep={bidKeep(auction.id, min)}
				/>
			) : null}
			{onlyBuyout || bidShort > 0 ? null : (
				<Button
					busy={pending}
					className="max-sm:flex-1"
					onClick={onBid}
					variant={leading ? "outline" : "default"}
				>
					<span className="inline-flex items-center">
						{bidLabel} (from
						<Credits cents={min} className="ml-1" />)
					</span>
				</Button>
			)}
			{buyoutShort > 0 ? (
				<GetCurrencyButton
					amount={buyoutShort}
					back={auctionHref(auction.id)}
					className="max-sm:flex-1"
					currency="credits"
					variant={onlyBuyout ? "default" : "outline"}
				>
					{onlyBuyout ? "Get credits" : "Get credits to buy now"}
				</GetCurrencyButton>
			) : null}
			{buyout === null || buyoutShort > 0 ? null : (
				<ConfirmButton
					busy={pending}
					className="max-sm:flex-1"
					confirmLabel="Buy now"
					description={
						<>
							<CurrencyAmount amount={buyoutCost} currency="credits" />{" "}
							{leading
								? "more will be taken from your balance, on top of your held bid."
								: "will be taken from your balance."}{" "}
							The auction ends and the item is yours.
						</>
					}
					onConfirm={onBuyout}
					size="default"
					title={`Buy ${name} now for ${formatCredits(buyout, { unit: true })}?`}
					variant={onlyBuyout ? "default" : "outline"}
				>
					<span className="inline-flex items-center">
						Buy now (
						<Credits cents={buyout} className="ml-0.5" />)
					</span>
				</ConfirmButton>
			)}
			<ShortNotes
				bidShort={bidShort}
				buyoutCost={buyoutCost}
				credits={viewer.credits}
			/>
		</>
	);
}
