import { SITE_SHELF_HREF } from "@/components/commerce/shop-filters";
import { INVENTORY_PAGES } from "@/config/inventory-pages";
import { LOADOUT_PAGES } from "@/config/loadout-pages";

import { type AddressRule, pageByKey } from "./rule";

const HOME = LOADOUT_PAGES.titan.path;

/** The part of the Loadout `?tab=` opened; a value it never had was the first part. */
function partOf(query: URLSearchParams): string {
	const tab = query.get("tab");
	if (tab === "site") {
		return LOADOUT_PAGES.site.path;
	}
	// The Cosmetics part is gone: the Shop sells what it had (#1944).
	if (tab === "cosmetics") {
		return SITE_SHELF_HREF;
	}
	if (tab !== "tf2") {
		return HOME;
	}
	const view = query.get("view");
	return LOADOUT_PAGES[view === "mine" || view === "browse" ? view : "tf2"]
		.path;
}

/** Old addresses (#1637) of the Loadout, its Builder and the inventory. */
export const LOADOUT_ADDRESSES: readonly AddressRule[] = [
	{
		from: HOME,
		keys: ["tab", "view"],
		to: (query) => (query.has("tab") ? partOf(query) : null),
	},
	pageByKey(INVENTORY_PAGES.inspect.path, "mode", {
		delete: INVENTORY_PAGES.delete.path,
		favourite: INVENTORY_PAGES.favourite.path,
		group: INVENTORY_PAGES.group.path,
		sell: INVENTORY_PAGES.sell.path,
	}),
];
