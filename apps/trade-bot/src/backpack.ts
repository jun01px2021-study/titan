// The bot's TF2 backpack: the key count of the inventory watchdog, and the
// receipt check before credit (#1253): gems or credits are only paid once the
// received items (their new, post-trade asset ids) are really in it.
import type TradeOfferManager from "steam-tradeoffer-manager";

import { withTimeout } from "./steam-call";
import type { EconItemLike } from "./steam-mapping";
import { KEY_MARKET_HASH_NAME } from "./validator";

/** The bot's TF2 items now (a fresh read from Steam). */
export function readBackpack(
	manager: TradeOfferManager
): Promise<EconItemLike[]> {
	return withTimeout<EconItemLike[]>(
		"getInventoryContents",
		(resolve, reject) =>
			manager.getInventoryContents(440, 2, false, (err, inventory) =>
				err ? reject(err) : resolve(inventory as unknown as EconItemLike[])
			)
	);
}

/** Mann Co. Supply Crate Keys among the items. */
export const countKeysIn = (items: EconItemLike[]): number =>
	items.filter((i) => i.market_hash_name === KEY_MARKET_HASH_NAME).length;

/** Whether every asset id is among the items. */
export function holdsAssets(
	items: EconItemLike[],
	assetIds: string[]
): boolean {
	const held = new Set(items.map((i) => String(i.assetid)));
	return assetIds.every((id) => held.has(id));
}
