// A Legend Egg hatches at any time and its legend drops no items (#1974), so
// the eggs in the store and the ones players own say so.
import { StoreItemModel } from "@hype/db";

import { invalidateStoreCatalog } from "./catalog-cache";
import { LEGEND_EGG_ITEMS } from "./released-items";

const oldStart = (name: string): string =>
	`Hatches Legend ${name.replace("Legend Egg ", "")} of Defeat the 7 Legends (the Legends page shows who it is) where you aim. In MvM the nearest robot becomes the giant legend, during a wave only; on normal servers it joins as a neutral legend that fights both teams.`;

/** The texts an egg had while its legend had to be awake: the first says it drops loot. */
export const oldLegendEggTexts = (name: string): [string, string] => [
	`${oldStart(name)} Damage to it does not count toward the shared legend health, but its loot drops as usual, with the usual limits. One legend per server at a time, then a 10 minute wait on the server; refused and not spent otherwise, or while that legend cannot fight. Not usable in Dodgeball or boss modes.`,
	`${oldStart(name)} It drops its weapon for that match, but no loot, and damage to it does not count toward the shared legend health. At most 3 legends are out on a server at a time, and you wait 10 minutes for your next egg; refused and not spent otherwise, or while that legend cannot fight. Not usable in Dodgeball or boss modes.`,
];

/**
 * The seven listed eggs get the new text. Only the exact old texts are
 * replaced, so a staff edit stays. Returns how many items changed.
 */
export async function fixLegendEggTexts(): Promise<number> {
	let changed = 0;
	for (const egg of LEGEND_EGG_ITEMS) {
		// biome-ignore lint/performance/noAwaitInLoops: seven small updates
		const { modifiedCount } = await StoreItemModel.updateMany(
			{
				description: { $in: oldLegendEggTexts(egg.name) },
				function: egg.function,
			},
			{ $set: { description: egg.description } }
		);
		changed += modifiedCount;
	}
	if (changed > 0) {
		invalidateStoreCatalog();
	}
	return changed;
}
