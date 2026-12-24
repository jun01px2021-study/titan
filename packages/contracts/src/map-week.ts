/**
 * The map of the week (titantf/titan#377): one community map every week, on
 * the home page and the Maps page. `GET /api/maps/week` is the same for
 * everybody. The staff side: ./staff-map-week.
 */
import { z } from "zod";

import { mapSummarySchema } from "./maps";

export const mapWeekSchema = z.object({
	/** Monday 00:00 UTC, when the next map of the week starts. */
	endsAt: z.string().datetime(),
	/** Null while there is none (no list, and no map fits by itself). */
	map: mapSummarySchema.nullable(),
});
export type MapWeek = z.infer<typeof mapWeekSchema>;
