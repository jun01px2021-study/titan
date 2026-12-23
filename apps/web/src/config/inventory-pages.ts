import type { InventoryMode } from "@hype/contracts/inventory";

/**
 * Your inventory and its quick modes (#1637), by what a click on an item
 * does: the one list behind the mode buttons
 * (components/inventory/inventory-modes.tsx), each page's title and
 * description, and the redirects of the old `/inventory?mode=sell` links
 * (lib/addresses/loadout.ts).
 */
export const INVENTORY_PAGES = {
	delete: {
		description: "Click an item in your inventory to delete it for good.",
		path: "/inventory/quick-delete",
		title: "Quick delete",
	},
	favourite: {
		description: "Click an item in your inventory to favourite it.",
		path: "/inventory/quick-favourite",
		title: "Quick favourite",
	},
	group: {
		description: "Click an item in your inventory to favourite every copy.",
		path: "/inventory/speed-favourite",
		title: "Speed favourite",
	},
	inspect: {
		description: "Browse and manage your inventory.",
		path: "/inventory",
		title: "Inventory",
	},
	sell: {
		description:
			"Click an item in your inventory to sell it back to the shop at once.",
		path: "/inventory/quicksell",
		title: "Quicksell",
	},
} as const satisfies Record<
	InventoryMode,
	{ description: string; path: string; title: string }
>;

/** What `pageMetadata` takes for one of the pages: the player's own, so not for search. */
export const inventorySeo = (mode: InventoryMode) => ({
	...INVENTORY_PAGES[mode],
	noindex: true,
});
