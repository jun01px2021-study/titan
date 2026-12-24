// The words of one copy where there is no tile to draw it (#1621): a
// notification, a mail and the Discord bot. The site and Titan Desktop have
// their own, the same words (packages/site components/items/item-words.ts).
import { plainText } from "@hype/contracts/colour-codes";
import type { ItemCopyView } from "@hype/contracts/item-copy";
import { paintLine } from "@hype/contracts/item-paint";
import { itemLevelLabel, typeHasLevel } from "@hype/contracts/item-schema";
import { styledName } from "@hype/contracts/item-styles";
import { quoted, realNameLine } from "@hype/contracts/item-tags";
import { itemTypeName } from "@hype/contracts/item-type-names";
import { petLines } from "@hype/contracts/pets/words";
import { shinyName } from "@hype/contracts/shiny";
import { strangeLine, strangePrefix } from "@hype/contracts/strange";
import { titleSizeLine } from "@hype/contracts/title-size";
import { unusualLine, unusualName } from "@hype/contracts/unusual-effects";
import { wearWords } from "@hype/contracts/weapon-wear";

/** An item with what the copy has; an item alone has only its own name. */
export interface WordedCopy
	extends Pick<
		ItemCopyView,
		| "customName"
		| "customText"
		| "level"
		| "paint"
		| "pet"
		| "shiny"
		| "strange"
		| "styles"
		| "titleSize"
		| "unusual"
		| "wear"
	> {
	readonly name: string;
	readonly type?: string | null;
}

/** "Unusual Champion", "Shiny Face-Melting Trail", or the name its owner gave it. */
export const copyName = ({
	customName,
	name,
	shiny,
	strange,
	styles,
	unusual,
}: WordedCopy): string =>
	shinyName(
		shiny,
		`${strangePrefix(strange, customName)}${unusualName(
			unusual,
			styledName(plainText(name).trim() || "Item", styles, customName)
		)}`
	);

/**
 * "Level 42 Title, Unusual Effect: Burning Flames, Paint Color: Aurora", or
 * null. A renamed copy says its real name first (#1358).
 */
export const copyDetail = ({
	customName,
	customText,
	level,
	name,
	paint,
	pet,
	strange,
	titleSize,
	type,
	unusual,
	wear,
}: WordedCopy): string | null =>
	[
		customName ? realNameLine(name) : "",
		level && typeHasLevel(type)
			? itemLevelLabel(level, itemTypeName(type ?? ""))
			: "",
		strange ? strangeLine(strange) : "",
		unusual ? unusualLine(unusual) : "",
		paint ? paintLine(paint) : "",
		titleSize ? titleSizeLine(titleSize.percent) : "",
		wear ? wearWords(wear) : "",
		...(pet ? petLines(pet) : []),
		customText ? quoted(customText) : "",
	]
		.filter(Boolean)
		.join(", ") || null;
