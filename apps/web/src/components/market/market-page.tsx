import type { BrowsePage, MarketPulse } from "@hype/contracts/market-browse";
import type { SupplyPage } from "@hype/contracts/supply";

import { MarketMerchant } from "@/components/merchants/merchants";
import { RememberedList } from "@/components/site/remembered-list";
import type { MarketSection } from "@/config/market-sections";
import { apiGet, apiGetOrNull, apiGetPublic } from "@/lib/api";
import { getMe } from "@/lib/session";

import {
	browseApiQuery,
	isPersonal,
	type MarketFilters,
	parseMarketView,
} from "./browse/filters";
import { MarketBrowser } from "./market-browser";
import type { CursorPage, Mysterybox } from "./types";

/** Seconds Next may reuse the viewer-independent reads (the API caches them 15 s). */
const REVALIDATE = 15;
/** A read that failed is left to the client view, which shows it with Retry. */
const none = () => undefined;

/**
 * The grid for the filters of the link. "I can afford" and "I can trade for
 * it" depend on the viewer: that read carries the session and is never
 * shared; every other one is the same for everyone.
 */
function loadGrid(filters: MarketFilters, signedIn: boolean) {
	const query = browseApiQuery(filters, { signedIn });
	if (signedIn && isPersonal(filters)) {
		return apiGet<BrowsePage>("/api/market/browse", query).catch(none);
	}
	return apiGetPublic<BrowsePage>("/api/market/browse", query, {
		revalidate: REVALIDATE,
	}).catch(none);
}

/** The Supply Store's limited offers (viewer aware, not cached). */
const loadLimited = () =>
	apiGetOrNull<SupplyPage>("/api/commerce/supply", { limited: 1 })
		.then((page) => page ?? undefined)
		.catch(none);

/**
 * The Market at one of its sections (config/market-sections.ts): the page of
 * each address draws this, and only reads what its section shows.
 */
export async function MarketPage({
	searchParams,
	section,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
	section: MarketSection;
}) {
	// Filters, sort, page and `?sell=<inventoryItemId>` (the inventory's "List
	// on Marketplace") come from the link.
	const view = parseMarketView(await searchParams, section);
	const onListings = section === "listings";
	const signedIn = Boolean(await getMe());
	const [page, pulse, boxes, limited] = await Promise.all([
		onListings ? loadGrid(view.filters, signedIn) : undefined,
		apiGetPublic<MarketPulse>(
			"/api/market/pulse",
			{},
			{ revalidate: REVALIDATE }
		).catch(none),
		section === "mysteryboxes"
			? apiGet<CursorPage<Mysterybox>>("/api/market/mysteryboxes").catch(none)
			: undefined,
		onListings ? loadLimited() : undefined,
	]);
	return (
		<>
			<MarketMerchant />
			<RememberedList
				at="/market"
				choices="type quality gender min max mode shiny afford tradable sort"
				linkedBy="q sell item"
				name="market"
			>
				<MarketBrowser
					initialBoxes={boxes}
					initialLimited={limited}
					initialPage={page}
					initialPulse={pulse}
					initialView={view}
				/>
			</RememberedList>
		</>
	);
}
