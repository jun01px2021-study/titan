"use client";

import { Button, buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import Link from "next/link";
import type { ReactNode } from "react";
import { Credits, Num } from "@/components/core/num";
import { ItemTile } from "@/components/items/item-tile";
import type { Listing, ListingWant } from "@/components/market/types";
import { UserChip } from "@/components/market/user-chip";
import { PetBrief } from "@/components/pets/pet-brief";
import { formatNumber } from "@/lib/format";

import { BlockBody } from "./block-state";
import { Panel } from "./panel";
import type { Block, MarketViewer } from "./types";

/** One wanted item as a small tile in its quality frame, with the quantity. */
export function WantTile({
	want,
	signedIn,
}: {
	want: ListingWant;
	signedIn: boolean;
}) {
	const enough = want.have >= want.quantity;
	const many = want.quantity > 1;
	return (
		<li className="flex w-16 flex-col items-center gap-1 text-center">
			<div className="relative">
				<ItemTile
					item={want.item}
					note={many ? `${formatNumber(want.quantity)} wanted` : undefined}
					size={48}
				/>
				{many ? (
					<span
						aria-hidden="true"
						className="absolute -right-1 -bottom-1 rounded-md bg-foreground px-1 font-semibold text-[11px] text-background tabular-nums"
					>
						×<Num value={want.quantity} />
					</span>
				) : null}
			</div>
			{signedIn ? (
				<span
					className={cn(
						"text-[11px] leading-tight",
						enough ? "font-medium text-success" : "text-muted-foreground"
					)}
				>
					You have <Num value={Math.min(want.have, want.quantity)} /> of{" "}
					<Num value={want.quantity} />
				</span>
			) : null}
		</li>
	);
}

/** "Trade for it", or the way to sign in. */
function TradeButton({
	listing,
	viewer,
	pending,
	onTrade,
}: {
	listing: Listing;
	viewer: MarketViewer | null;
	pending: boolean;
	onTrade: (listing: Listing) => void;
}) {
	if (!viewer) {
		return (
			<Link className={buttonVariants({ size: "sm" })} href="/login">
				Sign in to trade
			</Link>
		);
	}
	const own = viewer.userId === listing.seller.userId;
	return (
		<Button
			busy={pending}
			disabled={own || !listing.viewerCanFulfil}
			onClick={() => onTrade(listing)}
			size="sm"
		>
			Trade for it
		</Button>
	);
}

/** Why the viewer can't take the listing; nothing on a listing they can. */
function TradeNote({
	listing,
	viewer,
}: {
	listing: Listing;
	viewer: MarketViewer | null;
}) {
	const className = "text-muted-foreground text-xs";
	if (listing.stopped) {
		return <p className={className}>{listing.stopped}</p>;
	}
	const own = viewer?.userId === listing.seller.userId;
	if (!viewer || own || listing.viewerCanFulfil) {
		return null;
	}
	return (
		<p className={className}>
			{viewer.credits < listing.price ? (
				<>
					You need <Credits cents={listing.price - viewer.credits} /> more.
				</>
			) : (
				"You do not have everything this seller asks for."
			)}
		</p>
	);
}

/**
 * Listings of the item that ask for items instead of credits. Each row shows
 * what the seller wants as tiles, the credits on top if any, and "Trade for
 * it". A listing is instant and fixed: whoever has everything asked for gets
 * the item at once (a trade post, by contrast, is open to offers).
 */
export function ForTradeList({
	listings,
	viewer,
	pending,
	onTrade,
	footer,
}: {
	listings: Block<Listing[]>;
	viewer: MarketViewer | null;
	pending: boolean;
	onTrade: (listing: Listing) => void;
	footer?: ReactNode;
}) {
	const count = listings.data?.length ?? 0;
	// Nothing asks for items: the block would only be an empty frame.
	if (listings.data && count === 0) {
		return null;
	}
	return (
		<Panel
			aside={count > 0 ? `${count} listed, instant, fixed price` : undefined}
			id="for-trade"
			title="For items"
		>
			<BlockBody block={listings} what="the listings that ask for items">
				{(rows) => (
					<ul className="space-y-1 px-2">
						{rows.map((listing) => {
							const own = viewer?.userId === listing.seller.userId;
							return (
								<li
									className="space-y-2 rounded-xl px-2 py-2 transition-colors hover:bg-muted"
									key={listing.id}
								>
									<div className="flex items-center justify-between gap-2 text-sm">
										<UserChip className="min-w-0" user={listing.seller} />
										<span className="shrink-0 text-muted-foreground text-xs">
											{own ? "Your listing" : "wants"}
										</span>
									</div>
									<PetBrief pet={listing.item?.pet} />
									<ul
										aria-label="Wanted items"
										className="flex flex-wrap gap-2"
									>
										{listing.wants.map((want) => (
											<WantTile
												key={want.item.id}
												signedIn={Boolean(viewer) && !own}
												want={want}
											/>
										))}
									</ul>
									<div className="flex flex-wrap items-center justify-between gap-2">
										<span className="inline-flex items-center gap-1 text-muted-foreground text-xs">
											{listing.price > 0 ? (
												<>
													Plus
													<Credits cents={listing.price} /> on top
												</>
											) : (
												"No credits on top"
											)}
										</span>
										{listing.stopped ? null : (
											<TradeButton
												listing={listing}
												onTrade={onTrade}
												pending={pending}
												viewer={viewer}
											/>
										)}
									</div>
									<TradeNote listing={listing} viewer={viewer} />
								</li>
							);
						})}
					</ul>
				)}
			</BlockBody>
			{footer ? <div className="px-2 pt-2 empty:hidden">{footer}</div> : null}
		</Panel>
	);
}
