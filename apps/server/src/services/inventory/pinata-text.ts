// The Piñata's text names its fixed total (#1770), so the item that is on sale
// or already owned says what it gives.
import { PINATA_FUNCTION, PINATA_TEXT } from "@hype/contracts/pinata";
import { StoreItemModel } from "@hype/db";

import { invalidateStoreCatalog } from "./catalog-cache";

/** The text it had while its loot was random. */
export const OLD_PINATA_TEXT =
	"Puts up a piñata. When anyone breaks it, it spills the loot of a supply chest (gems, gold and XP badges) for everyone nearby. Not usable in MvM, Attack on Teufort or Dodgeball.";

/**
 * The listed Piñata (and its variants, which share the function) gets the text
 * with the total. Only the exact old text is replaced, so a staff edit stays.
 * Returns how many items changed.
 */
export async function fixPinataText(): Promise<number> {
	const { modifiedCount } = await StoreItemModel.updateMany(
		{ description: OLD_PINATA_TEXT, function: PINATA_FUNCTION },
		{ $set: { description: PINATA_TEXT } }
	);
	if (modifiedCount > 0) {
		invalidateStoreCatalog();
	}
	return modifiedCount;
}
