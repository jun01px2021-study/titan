import type { DailySales } from "@hype/contracts/daily-sales";
import type { Metadata } from "next";

import {
	kindParam,
	listsCatalogue,
	lookParam,
	parseShopFilters,
	shopItemsQuery,
} from "@/components/commerce/shop-filters";
import { ShopView } from "@/components/commerce/shop-view";
import type { Paged, ShopItem } from "@/components/commerce/types";
import { itemParam } from "@/components/items/share/shared-item";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetPublic } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Spend credits in the Titan shop: name tags, chat and name dyes, battle calls, death cries, taunt reactions and other TF2 server cosmetics and consumables.",
	path: "/shop",
	title: "Shop",
});

export default async function ShopPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const params = await searchParams;
	const filters = parseShopFilters(params);
	// Viewer-independent catalogue (the API marks it cacheFor 30 s): shared
	// through Next's data cache and rendered into the first HTML. The Titan+
	// perks are no shop items, so their chip fetches nothing.
	const kind = kindParam(params);
	const [initialData, initialDeals] = await Promise.all([
		listsCatalogue(filters, kind)
			? apiGetPublic<Paged<ShopItem>>(
					"/api/commerce/shop/items",
					shopItemsQuery(filters, kind),
					{ revalidate: 30 }
				).catch(() => undefined)
			: undefined,
		apiGetPublic<DailySales>(
			"/api/commerce/shop/daily-sales",
			{},
			{ revalidate: 30 }
		).catch(() => undefined),
	]);
	return (
		<>
			<JsonLd data={breadcrumbList([{ name: "Shop", path: "/shop" }])} />
			<ShopView
				initialData={initialData}
				initialDeals={initialDeals}
				initialFilters={filters}
				initialItem={itemParam(params)}
				initialKind={kind}
				initialLook={lookParam(params)}
			/>
		</>
	);
}
