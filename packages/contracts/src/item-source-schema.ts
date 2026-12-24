// The API shape of an `ItemSource` (apart from its wording, which client
// components import without zod: ./item-source).
import { z } from "zod";

import { ITEM_SOURCE_KINDS, type ItemSource } from "./item-source";

/** How an item was earned: what the player did, with its name or numbers. */
export const itemSourceSchema: z.ZodType<ItemSource> = z.object({
	id: z.string().optional(),
	kind: z.enum(ITEM_SOURCE_KINDS),
	name: z.string().optional(),
	numbers: z.array(z.number().int()).optional(),
	server: z.string().optional(),
});
