// The two Strange calls (#1358). Both answer with the copy as it is now and a
// line for the toast.
import type { InventoryRow } from "@hype/contracts/inventory";

import { api } from "@/lib/api-client";

export interface StrangeResult {
	item: InventoryRow;
	message: string;
}

const pathOf = (itemId: string) =>
	`/api/inventory/items/${encodeURIComponent(itemId)}`;

/** Make the copy `itemId` Strange. The Strangifier `toolId` is used up. */
export const makeStrange = (itemId: string, toolId: string) =>
	api.post<StrangeResult>(`${pathOf(itemId)}/strange`, { toolId });

/** Move all kills of the copy `fromId` to `itemId`. The tool is used up. */
export const moveStrangeKills = (
	itemId: string,
	fromId: string,
	toolId: string
) =>
	api.post<StrangeResult>(`${pathOf(itemId)}/strange-count`, {
		fromId,
		toolId,
	});
