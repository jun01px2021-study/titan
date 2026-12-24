// A Mega Hulk is one until he dies, attacks faster and hits harder (#1906), so
// the item that is on sale gets the text that says so.
import { StoreItemModel } from "@hype/db";

import { invalidateStoreCatalog } from "./catalog-cache";
import { MEGA_HULK } from "./titan-items";

/** The text it was released with. */
export const OLD_MEGA_HULK_TEXT =
	"You become a huge green giant with 100,000 health for 20 seconds. You walk at half speed, nothing can heal you, and a backstab still kills you. Ends early when you die, change team or the round ends. One every 10 minutes on each server. Needs a lot of room to grow. Normal servers and MvM, not in Dodgeball, boss modes, Prop Hunt, Deathrun or Slender Fortress; refused and not spent there, while you are dead or already another size, when your own health is already that high or while those 10 minutes run.";

/**
 * The listed Mega Hulk (and its variants, which share the function) gets the
 * new text. Only the exact old text is replaced, so a staff edit stays.
 * Returns how many items changed.
 */
export async function fixMegaHulkText(): Promise<number> {
	const { modifiedCount } = await StoreItemModel.updateMany(
		{ description: OLD_MEGA_HULK_TEXT, function: MEGA_HULK.function },
		{ $set: { description: MEGA_HULK.description } }
	);
	if (modifiedCount > 0) {
		invalidateStoreCatalog();
	}
	return modifiedCount;
}
