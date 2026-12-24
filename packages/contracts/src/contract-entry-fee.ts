/**
 * The entry fee staff can put on a contract (titantf/titan#214): taken once,
 * when the player takes it. The player sends the price they saw, so a price
 * that changed in between is never charged.
 */
import { z } from "zod";

export const ENTRY_FEE_CURRENCIES = ["credits", "gems"] as const;

/** Fits the game's 32-bit numbers: $1,000,000 in cents. */
export const ENTRY_FEE_MAX = 100_000_000;

export const EntryFeeSchema = z.object({
	/** Credits in cents, or a number of gems. */
	amount: z.number().int().min(1).max(ENTRY_FEE_MAX),
	currency: z.enum(ENTRY_FEE_CURRENCIES),
});
export type EntryFee = z.infer<typeof EntryFeeSchema>;

/**
 * Body of `POST /api/progression/hub/contracts/:id/take`: the entry fee the
 * player confirmed. Left out on a contract without one.
 */
export const HubTakeBodySchema = z.object({ fee: EntryFeeSchema.optional() });
export type HubTakeBody = z.infer<typeof HubTakeBodySchema>;
