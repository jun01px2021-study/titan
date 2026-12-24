"use client";

import { SHOP_SEASONAL_PATH } from "@hype/contracts/shop-paths";
import type { ShopSeasonal } from "@hype/contracts/shop-seasonal";
import { Button } from "@hype/ui/components/button";
import { CalendarClockIcon } from "lucide-react";
import Link from "next/link";

import { useSeasonal } from "./use-seasonal";

/** The shop header's way to /shop/seasonal, while something is on sale there. */
export function SeasonalLink({ initial }: { initial?: ShopSeasonal }) {
	const { query } = useSeasonal(initial);
	if (!query.data?.items.length) {
		return null;
	}
	return (
		<Button
			nativeButton={false}
			render={<Link href={SHOP_SEASONAL_PATH} />}
			variant="outline"
		>
			<CalendarClockIcon />
			Seasonal
		</Button>
	);
}
