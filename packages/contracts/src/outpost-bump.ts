// The auto-bump switch of a listing on the Outpost, for both kinds:
// PUT /api/market/posts/:id/auto-bump and
// PUT /api/tf2/trading/listings/:id/auto-bump.
import { z } from "zod";

export const autoBumpBodySchema = z.strictObject({ on: z.boolean() });
export type AutoBumpBody = z.infer<typeof autoBumpBodySchema>;
