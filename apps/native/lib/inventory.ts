// Inventory presentation rules shared by the inventory and sell screens.
// Platform-free.

import type { MoveRefusals } from "@hype/contracts/market";

interface ListableEntry {
	favourite: boolean;
	refusals?: MoveRefusals;
}

/**
 * Why a copy cannot be listed, or null: a favourite (the server answers
 * FAVOURITE) or an item that cannot be sold on the Marketplace (NOT_TRADABLE).
 */
export const listRefusal = (entry: ListableEntry): string | null =>
	entry.favourite
		? "Favourited · unfavourite to sell"
		: (entry.refusals?.market ?? null);

export const canList = (entry: ListableEntry): boolean =>
	listRefusal(entry) === null;

/**
 * Inventory header counts. The backpack has no size limit (`owner.maxSlots`
 * now counts market shelves, see SHELF_RULES), so only items and the copies
 * a game, a giveaway, the lottery or a mystery box holds right now.
 */
export function inventoryCountsLabel(
	summary: { held: number; total: number },
	format: (n: number) => string = String
): string {
	return [
		`${format(summary.total)} ${summary.total === 1 ? "item" : "items"}`,
		`${format(summary.held)} in games`,
	].join(" · ");
}
