import type { RevealOptions } from "@/components/items/brand-cards/brand-card-reveal";
import {
	brandCardOf,
	giftValue,
	valueLabel,
} from "@/components/items/brand-cards/spec";
import type { InventoryRow } from "./types";

/** What the reveal says when one of our own cards is used from the inventory. */
export function redeemReveal(
	item: InventoryRow,
	message: string
): RevealOptions | null {
	const spec = brandCardOf(item.image, item.name, item.function);
	if (!spec) {
		return null;
	}
	const value =
		spec.kind === "gift" ? giftValue(item.name, item.function) : null;
	let title = "Titan+ unlocked";
	if (spec.kind === "gift") {
		title =
			value === null ? "Gift card redeemed" : `${valueLabel(value)} added`;
	}
	return { line: message, quality: item.quality, spec, title };
}
