// Items that give a random item, or better odds on one (titantf/titan#1770).
// Nothing bought with credits, gems or money may do that, so no shop, cart,
// Supply Store offer, daily drop or game menu sells them. Copies players own
// keep working, and events, contracts and rewards may still give them out.

/**
 * The functions: every chest and fragment, the Stack of Chests, the Basket of
 * Eggs, the Golden Key (rolls the next chest twice), the MvM Tour Ticket (a
 * Rare Chest), the Giftapult (a random chest for someone else) and the Royal
 * Delivery (a supply drop). Not the Legend Eggs: a legend from an egg drops no
 * items (#1974). Some items keep a file path as their function, so the pattern
 * is tied to the start.
 */
export const RANDOM_ITEM_FUNCTION =
	/^(?:Chest(?:_|$)|Item_(?:Chest|StackOfChests|BasketOfEggs|GoldenKey|MvMTourTicket|Giftapult|RoyalDelivery))/iu;

/** True when using the item gives a random item or better odds on one. */
export const givesRandomItem = (item: { function?: unknown }): boolean =>
	typeof item.function === "string" && RANDOM_ITEM_FUNCTION.test(item.function);
