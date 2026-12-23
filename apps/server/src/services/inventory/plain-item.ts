import type { ItemCopyDef, ItemDef } from "@hype/contracts/inventory";
import { itemCopySchema } from "@hype/contracts/item-copy";

const COPY_FIELDS = new Set(Object.keys(itemCopySchema.shape));

/** The item without one copy's own fields, for a row that adds up several. */
export const plainItem = (item: ItemCopyDef): ItemDef =>
	Object.fromEntries(
		Object.entries(item).filter(([field]) => !COPY_FIELDS.has(field))
	) as unknown as ItemDef;
