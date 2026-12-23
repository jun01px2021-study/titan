// The zod checks of the feed's filter (./feed-kinds), for the API. Clients
// import ./feed-kinds alone, so zod stays out of their first load.
import { z } from "zod";

import { FEED_FROM, FEED_RARITIES } from "./feed-kinds";

/**
 * A saved choice. Kinds the server does not know are taken and dropped, so a
 * client of another version can still save.
 */
export const feedChoiceSchema = z.strictObject({
	from: z.enum(FEED_FROM),
	off: z.array(z.string().min(1).max(64)).max(100),
	rarity: z.enum(FEED_RARITIES).nullable(),
});

const list = z.string().max(1000).optional();

/** The filter in the query of a feed read; what it does not know is left out. */
export const feedChoiceQuerySchema = z.object({
	from: z.string().max(32).optional(),
	hide: list,
	rarity: z.string().max(32).optional(),
	show: list,
});
