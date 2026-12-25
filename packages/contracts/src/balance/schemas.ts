// The zod shape of the balance lists' values, for the API contracts. Apart
// from ./lists.ts, so the pages that only read a list do not load zod.
import { z } from "zod";

import type { BalanceAttribute } from "./lists";

/** One attribute of a weapon; of a subtitle, its text. */
export const balanceAttribute = z.object({
	name: z.string(),
	value: z.string(),
}) satisfies z.ZodType<BalanceAttribute>;
