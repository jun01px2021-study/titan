// Game contract — items domain: the item types as the in-game menus list them
// (#234). `GET /item-categories`: titan-items builds its backpack type list,
// the commands that open one type and the loadout slots it does not know by
// itself from this answer, so a new item type needs no plugin change. The
// types are the shop's categories (@hype/contracts/shop-categories).
import { z } from "zod";

import { LoadoutSlotKey } from "./items-slots";

/** A loadout slot an item type is worn in. */
export const ItemCategorySlot = z.object({
	/** Snapshot key (`loadout.slots.<key>`). */
	key: LoadoutSlotKey,
	/** The slot in the loadout menu: "Battle Cry 1". */
	label: z.string().min(1).max(47),
	/** The slot's `function` is a checked text (`#RRGGBB|text`), not the item's own function. */
	text: z.boolean(),
});

export const ItemCategory = z.object({
	/** Commands that open the backpack on this type, without "sm_" or "!". */
	commands: z.array(z.string().regex(/^[a-z0-9_]{1,24}$/)),
	/** The type in a list of types: "Battle Cries". */
	label: z.string().min(1).max(47),
	/** The name players see for one item's type: "Battle Cry". */
	name: z.string().min(1).max(47),
	/** Its loadout slots; empty for a type that is not worn. */
	slots: z.array(ItemCategorySlot),
	/** Stored item type, the `type` filter of the backpack: "Battle Call". */
	type: z.string().min(1).max(47),
});

export const ItemCategoriesResponse = z.object({
	/** Every type, in the order of the menus. */
	categories: z.array(ItemCategory),
});

export type ItemCategories = z.infer<typeof ItemCategoriesResponse>;
