// The Naming Tag and Description Tag calls (#1358): write on an owned item, and
// take the text off again. Both answer with the copy as it is now and a line
// for the toast (`ItemTagResult`).
import type { ItemTagResult } from "@hype/contracts/inventory";
import { ITEM_TAGS, type ItemTagKind } from "@hype/contracts/item-tags";

import { api } from "@/lib/api-client";

/** Where one copy's own name or description lives. */
const itemTagPath = (kind: ItemTagKind, itemId: string) =>
	`/api/inventory/items/${encodeURIComponent(itemId)}/${ITEM_TAGS[kind].path}`;

/** Write `text` on the copy `itemId`. The tag copy `toolId` is used up. */
export const writeItemTag = (
	kind: ItemTagKind,
	itemId: string,
	toolId: string,
	text: string
) => api.post<ItemTagResult>(itemTagPath(kind, itemId), { text, toolId });

/** Take the text off `itemId`. Costs nothing. */
export const clearItemTag = (kind: ItemTagKind, itemId: string) =>
	api.delete<ItemTagResult>(itemTagPath(kind, itemId));

/** Staff: take the text off anybody's item. The owner is told the reason. */
export const takeDownItemTag = (
	kind: ItemTagKind,
	itemId: string,
	reason: string
) =>
	api.post<{ message: string }>(`${itemTagPath(kind, itemId)}/takedown`, {
		reason,
	});
