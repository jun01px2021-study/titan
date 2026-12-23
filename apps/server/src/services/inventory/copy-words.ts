// The words of one copy where there is no tile to draw it (#1621): a
// notification, a mail and the Discord bot. The site and Titan Desktop have
// their own, the same words (packages/site components/items/item-words.ts).
import { plainText } from "@hype/contracts/colour-codes";
import type { ItemCopyView } from "@hype/contracts/item-copy";
import { paintLine } from "@hype/contracts/item-paint";
import { itemLevelLabel, typeHasLevel } from "@hype/contracts/item-schema";
import { styledName } from "@hype/contracts/item-styles";
import { itemTypeName } from "@hype/contracts/item-type-names";
import { titleSizeLine } from "@hype/contracts/title-size";
import { unusualLine, unusualName } from "@hype/contracts/unusual-effects";

/** An item with what the copy has; an item alone has only its own name. */
export interface WordedCopy
	extends Pick<
		ItemCopyView,
		"level" | "paint" | "styles" | "titleSize" | "unusual" | "wear"
	> {
	readonly name: string;
	readonly type?: string | null;
}

/** "Unusual Champion", "Architect Lv 5". */
export const copyName = ({ name, styles, unusual }: WordedCopy): string =>
	unusualName(unusual, styledName(plainText(name).trim() || "Item", styles));

/** "Level 42 Title, Unusual Effect: Burning Flames, Paint Color: Aurora", or null. */
export const copyDetail = ({
	level,
	paint,
	titleSize,
	type,
	unusual,
	wear,
}: WordedCopy): string | null =>
	[
		level && typeHasLevel(type)
			? itemLevelLabel(level, itemTypeName(type ?? ""))
			: "",
		unusual ? unusualLine(unusual) : "",
		paint ? paintLine(paint) : "",
		titleSize ? titleSizeLine(titleSize.percent) : "",
		wear ? `${wear.name}, ${wear.left} of ${wear.max}` : "",
	]
		.filter(Boolean)
		.join(", ") || null;
