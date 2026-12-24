// A Legend Egg hatches at any time and its legend drops no items (#1974), so
// the eggs in the store and the ones players own say so.
import { StoreItemModel } from "@hype/db";

import { invalidateStoreCatalog } from "./catalog-cache";
import { LEGEND_EGG_ITEMS } from "./released-items";

/** The text an egg had while its legend had to be awake and dropped items. */
export const oldLegendEggText = (name: string): string =>
	`Hatches Legend ${name.replace("Legend Egg ", "")} of Defeat the 7 Legends (the Legends page shows who it is) where you aim. In MvM the nearest robot becomes the giant legend, during a wave only; on normal servers it joins as a neutral legend that fights both teams. It drops its weapon for that match, but no loot, and damage to it does not count toward the shared legend health. At most 3 legends are out on a server at a time, and you wait 10 minutes for your next egg; refused and not spent otherwise, or while that legend cannot fight. Not usable in Dodgeball or boss modes.`;

/**
 * The seven listed eggs get the new text. Only the exact old text is replaced,
 * so a staff edit stays. Returns how many items changed.
 */
export async function fixLegendEggTexts(): Promise<number> {
	let changed = 0;
	for (const egg of LEGEND_EGG_ITEMS) {
		// biome-ignore lint/performance/noAwaitInLoops: seven small updates
		const { modifiedCount } = await StoreItemModel.updateMany(
			{ description: oldLegendEggText(egg.name), function: egg.function },
			{ $set: { description: egg.description } }
		);
		changed += modifiedCount;
	}
	if (changed > 0) {
		invalidateStoreCatalog();
	}
	return changed;
}
