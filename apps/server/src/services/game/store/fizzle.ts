// The roll that makes a consumable use fail (#310). One roll per
// `store.consume`, inside its transaction: the outcome is part of the stored
// result, so an event that is sent again gets the same outcome and never rolls
// again. The unit is spent either way.
import { randomInt } from "node:crypto";

import { failChanceOf } from "@hype/contracts/item-fail-chance";

/**
 * Whether this use fails. `shown` is the chance the player was shown before
 * the use: the roll never uses a higher one, so nobody loses an item to a
 * chance they were not told (an older plugin, or a chance staff just raised).
 */
export function rollFizzle(
	item: Parameters<typeof failChanceOf>[0],
	shown: number | undefined
): boolean {
	const chance = Math.min(failChanceOf(item), shown ?? 0);
	return chance > 0 && randomInt(100) < chance;
}
