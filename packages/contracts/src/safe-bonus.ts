/**
 * The one-off bonus staff put on the active safe of Break the Safe (#382).
 * Players read it as `bonus` on the safe (./casino).
 */
import { z } from "zod";

import { staffReasonSchema } from "./admin";
import { SAFE_BONUS_MAX } from "./casino";

/** POST /api/casino/admin/safe/bonus: whole dollars in cents, 0 takes it off. */
export const safeBonusSchema = staffReasonSchema.extend({
	bonus: z.number().int().min(0).max(SAFE_BONUS_MAX).multipleOf(100),
	/** The safe staff have on screen, so it never lands on the next one. */
	safeId: z.string().regex(/^[a-f0-9]{24}$/i, "Invalid id"),
});
export type SafeBonusInput = z.input<typeof safeBonusSchema>;
export type SafeBonus = z.output<typeof safeBonusSchema>;

export const safeBonusResultSchema = z.object({
	bonus: z.number().int(),
	safeNumber: z.number().int(),
});
export type SafeBonusResult = z.infer<typeof safeBonusResultSchema>;
