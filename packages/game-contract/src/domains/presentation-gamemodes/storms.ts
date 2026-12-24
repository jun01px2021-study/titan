// `GET /api/game/v1/storms`: the network Overcharge Storms (#1973), polled by
// titan-mvm. The same list for every server, so all of them start and end a
// Storm at the same moment; a server keeps its last answer while the API is away.
import { z } from "zod";

/** Storms listed at most: more than a day's plan at its highest setting. */
export const STORMS_MAX = 16;

export const StormGameSchema = z.object({
	/** Unix seconds. */
	endsAt: z.number().int(),
	/** `ocs-20261225-1`, or `staff-...` for one staff started. */
	id: z.string().max(31),
	kind: z.enum(["overcharge"]),
	/** Unix seconds. */
	startsAt: z.number().int(),
});
export type StormGame = z.infer<typeof StormGameSchema>;

export const StormsGameResponseSchema = z.object({
	/** Unix seconds of this answer: the servers count with the API's clock. */
	now: z.number().int(),
	/** The Storm running now and those of the next 24 hours, soonest first. */
	storms: z.array(StormGameSchema).max(STORMS_MAX),
});
export type StormsGameResponse = z.infer<typeof StormsGameResponseSchema>;
