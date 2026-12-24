import {
	SHOP_SEASONAL_PATH,
	type ShopSeasonal,
} from "@hype/contracts/shop-seasonal";
import type { Metadata } from "next";

import { SeasonalView } from "@/components/commerce/seasonal/seasonal-view";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGet } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Items the Titan shop sells for a limited time, with the time each one has left.",
	path: SHOP_SEASONAL_PATH,
	title: "Seasonal shop",
});

/** The shop's items with an end date (#312), each with its time left. */
export default async function SeasonalPage() {
	// Not from the data cache: the time left runs on this answer's time. When
	// it fails the browser asks again.
	const initial = await apiGet<ShopSeasonal>(
		"/api/commerce/shop/seasonal"
	).catch(() => undefined);
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Shop", path: "/shop" },
					{ name: "Seasonal", path: SHOP_SEASONAL_PATH },
				])}
			/>
			<SeasonalView initial={initial} />
		</>
	);
}
