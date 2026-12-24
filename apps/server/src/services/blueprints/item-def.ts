// As much of an item definition as crafting shows.
import type { CraftItemDef } from "@hype/contracts/blueprints";

import { type StoreItemLike, toItemDefView } from "../inventory/catalog";

export function craftItemDef(item: StoreItemLike): CraftItemDef {
	const { description, image, itemId, name, quality, type } =
		toItemDefView(item);
	return { description, image, itemId, name, quality, type };
}
