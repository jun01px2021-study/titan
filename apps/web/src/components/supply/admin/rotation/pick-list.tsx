"use client";

import type { SupplyDropPick } from "@hype/contracts/supply-drop";
import { Button } from "@hype/ui/components/button";
import { CurrencyAmount } from "@/components/core/currency-amount";
import { formatNumber } from "@/lib/format";

import { hoursLabel } from "../../format";
import type { OrdersOfferFilter } from "../orders-queue";
import { ItemThumb, itemName } from "./item-thumb";

/** Shop price struck through, the deal price and the percent off. */
export function PickPrice({ pick }: { pick: SupplyDropPick }) {
	return (
		<span className="inline-flex flex-wrap items-baseline justify-end gap-x-1.5 tabular-nums">
			{pick.compareAtPrice === null ? null : (
				<s className="text-muted-foreground text-xs">
					<span className="sr-only">Shop price </span>
					<CurrencyAmount
						amount={pick.compareAtPrice}
						className="line-through"
						currency={pick.currency}
					/>
				</s>
			)}
			<span className="font-medium">
				<CurrencyAmount amount={pick.price} currency={pick.currency} />
			</span>
			{pick.discount ? (
				<span className="rounded-full bg-success/15 px-1.5 font-medium text-success text-xs">
					-{pick.discount}%
				</span>
			) : null}
		</span>
	);
}

const stockText = (pick: SupplyDropPick): string =>
	`${formatNumber(pick.sold)} sold, ${formatNumber(pick.stockRemaining)} of ${formatNumber(pick.stockTotal)} left, arrives in ${hoursLabel(pick.deliveryDays * 24)}`;

/** Today's picks of one shelf: picture, rarity, price, sales and buyers. */
export function PickList({
	picks,
	onBuyers,
}: {
	picks: readonly SupplyDropPick[];
	onBuyers: (offer: OrdersOfferFilter) => void;
}) {
	return (
		<ul className="space-y-1.5">
			{picks.map((pick) => (
				<li
					className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg bg-tint p-2"
					key={pick.offerId}
				>
					<ItemThumb item={pick} />
					<div className="ml-auto flex items-center gap-3">
						<div className="text-right text-sm">
							<PickPrice pick={pick} />
							<p
								className={
									pick.stockRemaining === 0
										? "font-medium text-warning text-xs"
										: "text-muted-foreground text-xs"
								}
							>
								{pick.stockRemaining === 0 ? "Sold out, " : ""}
								{stockText(pick)}
							</p>
						</div>
						<Button
							onClick={() =>
								onBuyers({ id: pick.offerId, title: itemName(pick) })
							}
							size="sm"
							variant="outline"
						>
							Buyers
						</Button>
					</div>
				</li>
			))}
		</ul>
	);
}

/** One line per pick, for the history. */
export function CompactPicks({ picks }: { picks: readonly SupplyDropPick[] }) {
	return (
		<ul className="divide-y divide-border/60">
			{picks.map((pick) => (
				<li
					className="flex flex-wrap items-baseline justify-between gap-x-3 py-1 text-xs"
					key={pick.offerId}
				>
					<span className="min-w-0">
						<span className="font-medium">{itemName(pick)}</span>
						<span className="text-muted-foreground">
							{" "}
							{pick.quality}, {pick.kind === "drop" ? "drop" : "deal"}
						</span>
					</span>
					<span className="flex items-baseline gap-3 text-muted-foreground">
						<PickPrice pick={pick} />
						<span className="tabular-nums">
							{formatNumber(pick.sold)} of {formatNumber(pick.stockTotal)} sold
						</span>
					</span>
				</li>
			))}
		</ul>
	);
}
