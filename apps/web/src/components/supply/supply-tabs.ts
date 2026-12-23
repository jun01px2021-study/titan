// The tabs of the Supply Store and the address of each
// (config/supply-pages.ts), so a tab can be linked and survives a reload.
// Pure, bun-tested.
import { SUPPLY_PAGES, type SupplyTab } from "@/config/supply-pages";

const SUPPLY_TABS = Object.keys(SUPPLY_PAGES) as SupplyTab[];

/** The tabs a visitor has: Daily while it has picks, My orders signed in. */
export function supplyTabs({
	daily,
	signedIn,
}: {
	daily: boolean;
	signedIn: boolean;
}): SupplyTab[] {
	return SUPPLY_TABS.filter(
		(tab) => (tab !== "daily" || daily) && (tab !== "orders" || signedIn)
	);
}

/** The tab whose page is at `pathname`: Daily is the store's own address. */
export const supplyPageAt = (pathname: string): SupplyTab =>
	SUPPLY_TABS.find((tab) => SUPPLY_PAGES[tab].path === pathname) ?? "daily";

/** The open tab: the one of the address if it is shown, else the first. */
export function supplyTabAt(
	pathname: string,
	tabs: readonly SupplyTab[]
): SupplyTab {
	const wanted = supplyPageAt(pathname);
	return tabs.includes(wanted) ? wanted : (tabs[0] ?? "exclusives");
}
