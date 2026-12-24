"use client";

import { SHOP_SEASONAL_PATH } from "@hype/contracts/shop-paths";
import type { ShopSeasonal } from "@hype/contracts/shop-seasonal";
import { cn } from "@hype/ui/lib/utils";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";

import { SectionTitle } from "@/components/supply/section-title";

import { EndsIn } from "../seasonal/ends-in";
import { useSeasonal } from "../seasonal/use-seasonal";
import { SWIPE_ROW } from "./deals-shelf";
import { FrontTile } from "./front-tile";

/** One row on a wide shelf; the page has them all. */
const SHOWN = 5;

/**
 * The items on sale until a set moment (#312), the first to end in front, each
 * with its time left. Not drawn while there are none.
 */
export function SeasonalShelf({
	initial,
	onInspect,
}: {
	initial?: ShopSeasonal;
	onInspect: (itemId: string) => void;
}) {
	const { onEnd, query } = useSeasonal(initial);
	const { data } = query;
	if (!data?.items.length) {
		return null;
	}
	return (
		<section aria-labelledby="shop-seasonal" className="@container space-y-3">
			<div className="flex items-end justify-between gap-3">
				<SectionTitle id="shop-seasonal" title="Seasonal" />
				<Link
					className="inline-flex shrink-0 items-center gap-1 font-medium text-brand-text text-sm hover:underline max-md:min-h-11"
					href={SHOP_SEASONAL_PATH}
				>
					See all
					<ArrowRightIcon aria-hidden className="size-3.5" />
				</Link>
			</div>
			<div className="@2xl:grid @2xl:grid-cols-4 @4xl:grid-cols-5 @2xl:gap-3">
				<div className={SWIPE_ROW}>
					{data.items.slice(0, SHOWN).map((item, index) => (
						<FrontTile
							className={cn(
								"@2xl:w-auto w-39 shrink-0 snap-start",
								// Four columns: the fifth would start a second row.
								index === SHOWN - 1 && "@4xl:flex @2xl:hidden"
							)}
							item={item}
							key={item.id}
							onInspect={onInspect}
							timeLeft={
								<EndsIn now={data.now} onEnd={onEnd} rules={item.saleRules} />
							}
						/>
					))}
				</div>
			</div>
		</section>
	);
}
