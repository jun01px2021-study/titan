import { itemParam } from "@/components/items/share/shared-item";

import {
	favouritesParam,
	kindParam,
	lookParam,
	namesCategory,
	parseShopFilters,
} from "./shop-filters";

/** What a shop address opens, as one text: the same text is the same view. */
export const shopLink = (
	params: Record<string, string | string[] | undefined>
): string =>
	JSON.stringify([
		parseShopFilters(params),
		namesCategory(params),
		kindParam(params),
		lookParam(params),
		itemParam(params),
		favouritesParam(params),
	]);
