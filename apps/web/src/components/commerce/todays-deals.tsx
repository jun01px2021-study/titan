"use client";

import type { DailySales } from "@hype/contracts/daily-sales";
import { useQuery } from "@tanstack/react-query";
import { type ComponentProps, useId } from "react";

import { CreditsIcon } from "@/components/core/currency-icon";
import { Credits } from "@/components/core/num";
import { useEquipDialog } from "@/components/inventory/equip-button";
import { TimeLeft } from "@/components/supply/time-left";
import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";

import { FavouriteButton } from "./favourites";
import { ItemCard } from "./item-card";
import { DEFAULT_SHOP_FILTERS } from "./shop-filters";
import { TileFooter } from "./shop-grid";

const MINUTE = 60_000;
const DAY = 86_400_000;

/**
 * Whether new deals are due: the last minute of a day, and the first minutes
 * of one that has none yet (the server rolls them within a minute of 00:00).
 */
function dealsDue(deals: DailySales | undefined): boolean {
	if (!deals) {
		return false;
	}
	const left = Date.parse(deals.endsAt) - Date.parse(deals.now);
	return left < MINUTE || (deals.items.length === 0 && left > DAY - 5 * MINUTE);
}

/**
 * Today's deals: the shop items with a discount for this UTC day, and the
 * time until they change. One row that scrolls sideways. Nothing shows while
 * there are none (staff turned them off).
 */
function TodaysDeals({
	initialData,
	onInspect,
}: {
	initialData?: DailySales;
	onInspect: (itemId: string) => void;
}) {
	const headingId = useId();
	const equipDialog = useEquipDialog();
	const { data, refetch } = useQuery({
		initialData,
		// The server page may come from a shared copy: as old as its clock says.
		initialDataUpdatedAt: initialData && Date.parse(initialData.now),
		queryFn: () => api.get<DailySales>("/api/commerce/shop/daily-sales"),
		queryKey: ["commerce", "shop", "daily-sales"],
		refetchInterval: livePoll<DailySales>((deals) =>
			dealsDue(deals) ? MINUTE : false
		),
	});
	if (!data?.items.length) {
		return null;
	}
	return (
		<section aria-labelledby={headingId} className="mb-5 space-y-2">
			{equipDialog.layer}
			<div className="flex flex-wrap items-baseline justify-between gap-x-3">
				<h2 className="font-semibold text-lg" id={headingId}>
					Today's deals
				</h2>
				<p className="text-muted-foreground text-sm">
					New deals in{" "}
					<TimeLeft
						className="font-medium text-foreground"
						doneLabel="a moment"
						key={data.endsAt}
						onDone={() => refetch()}
						serverNow={data.now}
						to={data.endsAt}
					/>
				</p>
			</div>
			<div className="max-sm:page-bleed flex gap-3 overflow-x-auto pb-1">
				{data.items.map((item) => (
					<ItemCard
						// Six fill the row on a wide screen, like the grid below.
						className="w-40 shrink-0 lg:w-[calc((100%-3.75rem)/6)]"
						corner={
							<FavouriteButton
								className="bg-background/70 backdrop-blur-sm"
								itemId={item.id}
							/>
						}
						footer={
							<>
								<p className="mb-1.5 text-center text-muted-foreground text-xs">
									<span className="sr-only">Usual price </span>
									<s className="inline-flex items-center gap-1">
										<CreditsIcon className="size-3" />
										<Credits cents={item.price} />
									</s>
								</p>
								<TileFooter item={item} onEquip={equipDialog.equip} />
							</>
						}
						item={item}
						key={item.id}
						onInspect={() => onInspect(item.id)}
					/>
				))}
			</div>
		</section>
	);
}

/** Today's deals, on the plain front page of the shop only. */
export function DealsShelf({
	category,
	favouritesOnly,
	search,
	...props
}: ComponentProps<typeof TodaysDeals> & {
	category: string;
	favouritesOnly: boolean;
	search: string;
}) {
	return category !== DEFAULT_SHOP_FILTERS.category ||
		search ||
		favouritesOnly ? null : (
		<TodaysDeals {...props} />
	);
}
