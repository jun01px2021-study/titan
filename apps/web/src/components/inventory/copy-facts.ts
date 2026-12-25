// What tells one copy of an item from the next (#1624): a line for each fact,
// the first of them its title in the list of copies.
import { plainText } from "@hype/contracts/colour-codes";
import { formatSerial } from "@hype/contracts/item-history-limits";
import { paintLine } from "@hype/contracts/item-paint";
import { quoted } from "@hype/contracts/item-tags";
import { petLines } from "@hype/contracts/pets/words";
import { SHINY_LABEL } from "@hype/contracts/shiny";
import { strangeLine } from "@hype/contracts/strange";
import { unusualLine } from "@hype/contracts/unusual-effects";
import { headLabel } from "@/components/bounty-heads/head-text";
import { giftLine } from "@/components/items/gift-line";
import type { SiteItem } from "@/components/items/preview/preview-from";
import { wearText } from "@/components/items/weapon-wear";
import { opensInText } from "./capsule-time";

/** The fields of a copy that tell it apart. */
type CopyLike = Pick<
	SiteItem,
	| "customName"
	| "customText"
	| "gift"
	| "head"
	| "level"
	| "name"
	| "opensAt"
	| "paint"
	| "pet"
	| "serial"
	| "shiny"
	| "strange"
	| "unusual"
	| "wear"
	| "wrap"
> & { favourite?: boolean };

/** "Level 42", "#8,476,412", "Paint Color: Pink as Hell"; its name if none. */
export function copyFacts(copy: CopyLike): string[] {
	const facts = [
		copy.customName ? quoted(copy.customName) : null,
		...(copy.pet ? petLines(copy.pet) : []),
		copy.head ? headLabel(copy.head) : null,
		typeof copy.level === "number" ? `Level ${copy.level}` : null,
		copy.opensAt ? opensInText(copy.opensAt) : null,
		copy.serial ? formatSerial(copy.serial) : null,
		copy.shiny ? SHINY_LABEL : null,
		copy.strange ? strangeLine(copy.strange) : null,
		copy.unusual ? unusualLine(copy.unusual) : null,
		copy.paint ? paintLine(copy.paint) : null,
		copy.wear ? wearText(copy.wear) : null,
		copy.gift ? giftLine(copy.gift) : null,
		copy.customText ? quoted(copy.customText) : null,
		copy.wrap ? "Wrapped" : null,
		copy.favourite ? "Favourite" : null,
	].filter((fact) => fact !== null);
	return facts.length > 0 ? facts : [plainText(copy.name)];
}
