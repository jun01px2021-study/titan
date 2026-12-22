// The name and picture of an item with its attributes, one way for items read
// from Steam and for specs a trader sends: the unusual effect and the skin by
// name, and the skin's picture on that weapon where there is one.

import type { SkinChoice } from "@hype/contracts/tf2-items/look";
import type { ItemSpec } from "@hype/contracts/tf2-trading/item-spec";
import type { CatalogItem } from "@hype/contracts/tf2-trading/items";
import { specDisplayName } from "@hype/contracts/tf2-trading/naming";

export interface FaceCatalog {
	/** The name of an unusual effect by its id. */
	effectName: (id: number) => string | undefined;
	/**
	 * The skins an item can have, their pictures as addresses; undefined while
	 * no skin data is published.
	 */
	skins: (defindex: number) => readonly SkinChoice[] | undefined;
}

export function itemFace(
	catalog: FaceCatalog,
	item: CatalogItem,
	spec: ItemSpec
): { iconUrl: string; name: string } {
	const skin =
		spec.skin === undefined
			? undefined
			: catalog
					.skins(item.defindex)
					?.find((choice) => choice.id === spec.skin);
	return {
		iconUrl: skin?.picture ?? item.iconUrl,
		name: specDisplayName(
			spec,
			item.name,
			spec.effect === undefined ? undefined : catalog.effectName(spec.effect),
			// A war paint is already named after its skin.
			item.kind === "warpaint" ? undefined : skin?.name
		),
	};
}
