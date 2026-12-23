// The Title Resizer calls (#1676): use one on an owned title, and give the
// title its normal size back. Both answer with the copy as it is now and a
// line for the toast (`TitleSizeResult`).
import type { TitleSizeResult } from "@hype/contracts/inventory";

import { api } from "@/lib/api-client";

/** Where one inventory copy's title size lives. */
const titleSizePath = (itemId: string) =>
	`/api/inventory/items/${encodeURIComponent(itemId)}/title-size`;

/**
 * Show the title copy `itemId` at `percent` of the normal size. The Title
 * Resizer copy `toolId` is used up.
 */
export const applyTitleSize = (
	itemId: string,
	toolId: string,
	percent: number
) => api.post<TitleSizeResult>(titleSizePath(itemId), { percent, toolId });

/** Give `itemId` its normal size back. Costs nothing. */
export const resetTitleSize = (itemId: string) =>
	api.delete<TitleSizeResult>(titleSizePath(itemId));
