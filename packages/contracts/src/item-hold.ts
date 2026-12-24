// The hold on items (#483): for 3 days a copy cannot leave its owner. The rule
// is in apps/server services/market/item-hold.ts; clients only show it.
import { z } from "zod";

/** How long a hold lasts: 72 hours on the server's clock. */
export const ITEM_HOLD_MS = 72 * 3_600_000;

/**
 * `account`: the owner signed up. `steam`: the owner linked a Steam account.
 * `bought`: this copy was bought with real money or with new gems.
 */
export const ITEM_HOLD_REASONS = ["account", "steam", "bought"] as const;
export type ItemHoldReason = (typeof ITEM_HOLD_REASONS)[number];

export const itemHoldSchema = z.object({
	reason: z.enum(ITEM_HOLD_REASONS),
	/** The reason and end time in words, as a refused move says it. */
	text: z.string(),
	/** ISO time from which the copy is free. */
	until: z.string(),
});
export type ItemHold = z.infer<typeof itemHoldSchema>;
