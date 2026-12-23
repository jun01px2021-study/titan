import { shownName } from "@hype/contracts/colour-codes";
import { styledName } from "@hype/contracts/item-styles";
import { unusualName } from "@hype/contracts/unusual-effects";
import { ColouredText } from "@/components/name-tags/coloured-text";
import type { InventoryRow } from "./types";

/** "Unusual Rare Party Hat": a copy's rarity and name, in its own colours. */
export function ItemFullName({ item }: { item: InventoryRow }) {
	return (
		<>
			{unusualName(item.unusual, item.quality)}{" "}
			<ColouredText text={styledName(shownName(item), item.styles)} />
		</>
	);
}
