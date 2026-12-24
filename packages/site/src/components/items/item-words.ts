// The words of an item in a post or a text (#840, #1429, #1621), the same on
// the site and in Titan Desktop: its name as this copy shows it, and what the
// copy has besides its item.
import { plainText } from "@hype/contracts/colour-codes";
import { itemLevelLabel } from "@hype/contracts/item-level";
import { giftTitle } from "@hype/contracts/item-origin";
import { styledName } from "@hype/contracts/item-styles";
import { quoted, realNameLine } from "@hype/contracts/item-tags";
import { itemTypeName } from "@hype/contracts/item-type-names";
import { normalizeQuality } from "@hype/contracts/items";
import { petLines } from "@hype/contracts/pets/words";
import { shinyName } from "@hype/contracts/shiny";
import { strangeLine, strangePrefix } from "@hype/contracts/strange";
import { titleSizeLine } from "@hype/contracts/title-size";
import { unusualLine, unusualName } from "@hype/contracts/unusual-effects";

import { wearText } from "@/components/items/weapon-wear";
import { formatNumber } from "@/lib/format";
import type { ItemCardProps } from "@/lib/item-slots";

const joined = (words: readonly string[], by: string) =>
	words.filter(Boolean).join(by);

const qualityWord = ({ quality }: ItemCardProps) =>
	normalizeQuality(quality) ?? quality;

/** "x3" on a tile and "3x" before a name: only when there are several. */
export const severalOf = ({ count = 1 }: ItemCardProps): string =>
	count > 1 ? formatNumber(count) : "";

/** "3x Fancy Hat", "Shiny Champion", "Unusual Champion", "Architect Lv 5". */
export function itemLabel(item: ItemCardProps): string {
	const name = shinyName(
		item.shiny,
		`${strangePrefix(item.strange, item.customName)}${unusualName(
			item.unusual,
			styledName(item.name, item.styles, item.customName)
		)}`
	);
	const several = severalOf(item);
	return several ? `${several}x ${name}` : name;
}

/** What a copy has of its own: its words, effect, title size, wear and gift. */
const copyFacts = (item: ItemCardProps): string[] => {
	const { customName, customText, gift, pet, titleSize } = item;
	const { strange, unusual, wear } = item;
	return [
		customName ? realNameLine(item.name) : "",
		customText ? quoted(customText) : "",
		...(pet ? petLines(pet) : []),
		strange ? strangeLine(strange) : "",
		unusual ? unusualLine(unusual) : "",
		titleSize ? titleSizeLine(titleSize.percent) : "",
		wear ? wearText(wear) : "",
		gift ? plainText(giftTitle(gift)) : "",
	];
};

/** "Rare, Level 42, Unusual Effect: Sunbeams, Field-Tested, 200 of 400". */
export const itemFacts = (item: ItemCardProps): string =>
	joined(
		[qualityWord(item), itemLevelLabel(item.level, ""), ...copyFacts(item)],
		", "
	);

/** The line under the name of an item card: "Rare · Level 42 Hat". */
export const itemKind = (item: ItemCardProps): string =>
	joined(
		[
			qualityWord(item),
			item.type ? itemLevelLabel(item.level, itemTypeName(item.type)) : "",
		],
		" · "
	);

/** An item card for a screen reader: its name, its kind and the rest. */
export const itemCardWords = (item: ItemCardProps): string =>
	joined([itemLabel(item), itemKind(item), ...copyFacts(item)], ", ");
