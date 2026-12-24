"use client";

import { buttonVariants } from "@hype/ui/components/button";
import Link from "next/link";
import type { ComponentProps } from "react";
import { ConfirmButton } from "@/components/core/confirm-button";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { Credits } from "@/components/core/num";
import type { Listing, MarketItem } from "@/components/market/types";
import { PetBrief } from "@/components/pets/pet-brief";
import type { MarketViewer } from "./types";

type Size = ComponentProps<typeof ConfirmButton>["size"];

/**
 * Buys one listing after a confirmation that restates the price. Signed out
 * it is a link to the login page; on the viewer's own listing, or without
 * enough credits, it is disabled.
 */
export function BuyButton({
	item,
	listing,
	viewer,
	pending,
	onBuy,
	label = "Buy",
	size = "sm",
	className,
}: {
	item: MarketItem;
	listing: Listing;
	viewer: MarketViewer | null;
	pending: boolean;
	onBuy: (listing: Listing) => void;
	/** Verb before the price: "Buy" gives "Buy ($12.40)". */
	label?: string;
	size?: Size;
	className?: string;
}) {
	const price = (
		<span className="inline-flex items-center">
			(<Credits cents={listing.price} />)
		</span>
	);
	if (!viewer) {
		return (
			<Link className={buttonVariants({ className, size })} href="/login">
				Login to {label} {price}
			</Link>
		);
	}
	const own = viewer.userId === listing.seller.userId;
	return (
		<ConfirmButton
			busy={pending}
			className={className}
			confirmLabel="Buy"
			description={
				<>
					<CurrencyAmount amount={listing.price} currency="credits" /> will be
					taken from your balance.
					<PetBrief className="mt-1.5" pet={listing.item?.pet} />
				</>
			}
			disabled={own || viewer.credits < listing.price}
			onConfirm={() => onBuy(listing)}
			size={size}
			title={`Buy ${[item.quality, item.name].filter(Boolean).join(" ")} from ${listing.seller.name}?`}
			variant="default"
		>
			{label} {price}
		</ConfirmButton>
	);
}
