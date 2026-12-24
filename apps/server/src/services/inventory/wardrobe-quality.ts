// The rarity of a Wardrobe item: it has one price per kind, and the rarity
// follows the price.
import type { WardrobeKind } from "@hype/contracts/wardrobe-catalog";

import type { CatalogItemDef } from "./released-items";

export const WARDROBE_QUALITY: Record<WardrobeKind, CatalogItemDef["quality"]> =
	{
		avatar: "Rare",
		stance: "Common",
		taunt: "Uncommon",
		unusual: "Epic",
	};
