// The tabs of the Supply Store and their name in the address bar
// (/supply?tab=exclusives), so a tab can be linked and survives a reload.
// Pure, bun-tested.

export const SUPPLY_TABS = ["daily", "exclusives", "stock", "orders"] as const;

export type SupplyTab = (typeof SUPPLY_TABS)[number];

export const SUPPLY_TAB_LABELS: Record<SupplyTab, string> = {
	daily: "Daily",
	exclusives: "Exclusives",
	orders: "My orders",
	stock: "Always in stock",
};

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

/** The open tab: the one asked for if it is shown, else the first. */
export function supplyTabFrom(
	param: string | null | undefined,
	tabs: readonly SupplyTab[]
): SupplyTab {
	const wanted = param?.trim().toLowerCase();
	return tabs.find((tab) => tab === wanted) ?? tabs[0] ?? "exclusives";
}

/** `query` with the tab set; the first tab needs none. The rest stays. */
export function withSupplyTab(
	query: string,
	tab: SupplyTab,
	tabs: readonly SupplyTab[]
): string {
	const params = new URLSearchParams(query);
	if (tab === tabs[0]) {
		params.delete("tab");
	} else {
		params.set("tab", tab);
	}
	const text = params.toString();
	return text ? `?${text}` : "";
}
