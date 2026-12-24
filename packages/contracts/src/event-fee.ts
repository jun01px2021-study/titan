// The gem fee of a new event (#396): the price a player is shown, and the
// setting staff edit on /admin/events.
import { z } from "zod";

import { EVENT_FEE_MAX } from "./event-fee-limits";

/** GET /api/events/fee: what the signed-in player pays now. Staff pay 0. */
export const eventFeeSchema = z.object({
	gems: z.number().int().min(0).max(EVENT_FEE_MAX),
});
export type EventFee = z.infer<typeof eventFeeSchema>;

/** PUT /api/events/admin/fee. 0 switches the fee off. */
export const eventFeeInputSchema = eventFeeSchema.extend({
	reason: z.string().trim().min(3).max(500),
});
export type EventFeeInput = z.infer<typeof eventFeeInputSchema>;

/** The setting as staff see it. `updatedAt` is null until it is saved once. */
export const eventFeeSettingsSchema = eventFeeSchema.extend({
	updatedAt: z.string().nullable(),
});
export type EventFeeSettings = z.infer<typeof eventFeeSettingsSchema>;
