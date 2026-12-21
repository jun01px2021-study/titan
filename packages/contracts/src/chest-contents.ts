/**
 * What a chest can give, before it is opened (#125):
 * `GET /api/inventory/chests/contents/:itemId`. The server builds every pool
 * from the same rule the opening draws from, so the list never shows an item
 * the chest cannot give (or leaves out one it can).
 */
import { z } from "zod";

import type { ItemDef } from "./inventory";
import { itemDefSchema } from "./inventory-schemas";

/** One pool a chest roll draws from, uniformly. */
export interface ChestContentsPool {
	/** Chance in percent that a roll draws from this pool at all. */
	chancePct: number;
	/** The pool, rarest first (capped by the server; `total` counts all). */
	items: ItemDef[];
	/** "base": the chest's own pool; "upgrade": the next rarity. */
	kind: "base" | "upgrade";
	/** Items in the whole pool (each is drawn with chancePct / total). */
	total: number;
}

export interface ChestContents {
	chest: ItemDef;
	pools: ChestContentsPool[];
}

export const chestContentsSchema = z.object({
	chest: itemDefSchema,
	pools: z.array(
		z.object({
			chancePct: z.number(),
			items: z.array(itemDefSchema),
			kind: z.enum(["base", "upgrade"]),
			total: z.number(),
		})
	),
});

// Compile-time check: the schema describes exactly the exported type.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : never) : never;
export const CHEST_CONTENTS_SCHEMA_MATCHES: Same<
	z.infer<typeof chestContentsSchema>,
	ChestContents
> = true;
