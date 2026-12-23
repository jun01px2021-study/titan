// What tells one copy of an item from the next (#1624): a line for each fact,
// the first of them its title in the list of copies.
import { plainText } from "@hype/contracts/colour-codes";
import { formatSerial } from "@hype/contracts/item-history-limits";
import { paintLine } from "@hype/contracts/item-paint";
import { unusualLine } from "@hype/contracts/unusual-effects";
import { headLabel } from "@/components/bounty-heads/head-text";
import { giftLine } from "@/components/items/gift-line";
import { wearText } from "@/components/items/weapon-wear";
import type { InventoryRow } from "./types";

/** "Level 42", "#8,476,412", "Paint Color: Pink as Hell"; its name if none. */
export function copyFacts(copy: InventoryRow): string[] {
	const facts = [
		copy.head ? headLabel(copy.head) : null,
		typeof copy.level === "number" ? `Level ${copy.level}` : null,
		copy.serial ? formatSerial(copy.serial) : null,
		copy.unusual ? unusualLine(copy.unusual) : null,
		copy.paint ? paintLine(copy.paint) : null,
		copy.wear ? wearText(copy.wear) : null,
		copy.gift ? giftLine(copy.gift) : null,
		copy.wrap ? "Wrapped" : null,
		copy.favourite ? "Favourite" : null,
	].filter((fact) => fact !== null);
	return facts.length > 0 ? facts : [plainText(copy.name)];
}
