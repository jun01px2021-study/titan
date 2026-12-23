// The words of one copy where there is no tile to draw it (#1621): a mail and
// the Discord bot. The site and Titan Desktop have their own, the same words
// (packages/site components/items/item-words.ts).
import { plainText } from "@hype/contracts/colour-codes";
import type { ItemCopyView } from "@hype/contracts/item-copy";
import { itemLevelLabel } from "@hype/contracts/item-schema";
import { styledName } from "@hype/contracts/item-styles";
import { itemTypeName } from "@hype/contracts/item-type-names";
import { unusualLine, unusualName } from "@hype/contracts/unusual-effects";

/** An item with what the copy has; an item alone has only its own name. */
export interface WordedCopy
	extends Pick<ItemCopyView, "level" | "styles" | "unusual"> {
	readonly name: string;
	readonly type?: string | null;
}

/** "Unusual Champion", "Architect Lv 5". */
export const copyName = ({ name, styles, unusual }: WordedCopy): string =>
	unusualName(unusual, styledName(plainText(name).trim() || "Item", styles));

/** "Level 42 Title, Unusual Effect: Burning Flames", or null. */
export const copyDetail = ({
	level,
	type,
	unusual,
}: WordedCopy): string | null =>
	[
		level ? itemLevelLabel(level, itemTypeName(type ?? "")) : "",
		unusual ? unusualLine(unusual) : "",
	]
		.filter(Boolean)
		.join(", ") || null;
