// The rarity of a Wardrobe item: one per stored kind, following its price. An
// avatar cost more before it was a moving pose (#1968) and keeps its rarity.
import type { WardrobeKind } from "@hype/contracts/wardrobe-catalog";

import type { CatalogItemDef } from "./released-items";

export const WARDROBE_QUALITY: Record<WardrobeKind, CatalogItemDef["quality"]> =
	{
		avatar: "Rare",
		stance: "Common",
		taunt: "Uncommon",
		unusual: "Epic",
	};
