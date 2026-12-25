"use client";

import { SHOP_SEASONAL_PATH } from "@hype/contracts/shop-paths";
import type { ShopSeasonal } from "@hype/contracts/shop-seasonal";
import { cn } from "@hype/ui/lib/utils";

import { SHELF_TILE, Shelf } from "@/components/site/shelf";

import { EndsIn } from "../seasonal/ends-in";
import { useSeasonal } from "../seasonal/use-seasonal";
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
		<Shelf
			columns="@2xl:grid-cols-4 @4xl:grid-cols-5"
			id="shop-seasonal"
			link={{ href: SHOP_SEASONAL_PATH }}
			title="Seasonal"
		>
			{data.items.slice(0, SHOWN).map((item, index) => (
				<FrontTile
					className={cn(
						SHELF_TILE,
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
		</Shelf>
	);
}
