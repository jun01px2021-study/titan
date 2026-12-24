import { shownName } from "@hype/contracts/colour-codes";
import { styledName } from "@hype/contracts/item-styles";
import { unusualName } from "@hype/contracts/unusual-effects";
import type { SiteItem } from "@/components/items/preview/preview-from";
import { ColouredText } from "@/components/name-tags/coloured-text";

type Named = Pick<
	SiteItem,
	"colouredName" | "customName" | "name" | "quality" | "styles" | "unusual"
>;

/**
 * "Unusual Rare Party Hat": a copy's rarity and name, in its own colours. One
 * its owner named (#1358) is only that name, in quotes, as in TF2.
 */
export function ItemFullName({ item }: { item: Named }) {
	return (
		<>
			{unusualName(item.unusual, item.customName ? "" : (item.quality ?? ""))}{" "}
			<ColouredText
				text={styledName(shownName(item), item.styles, item.customName)}
			/>
		</>
	);
}
