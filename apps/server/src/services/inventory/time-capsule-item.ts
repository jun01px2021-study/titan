// The Time Capsule as a catalog item (titantf/titan#935, ./time-capsule.ts). It is
// opened by the API, so it does not wait for a game contract function: the
// packages-inventory job adds it with the deploy that can open it.
import { ensureReleasedItems, type ReleasedItemDef } from "./released-items";
import { TIME_CAPSULE_FUNCTION, TIME_CAPSULE_ID } from "./time-capsule";

/**
 * Its worth: two rolls of a Rare chest. The price is under that of two Rare items
 * together, and the shop pays back at most 60% of an item's price, so opening
 * capsules to sell what is inside earns nothing.
 */
export const TIME_CAPSULE: ReleasedItemDef = {
	description:
		"Sealed for 7 days from the day you get it. After that you can open it: it rolls twice like a Rare chest, and you keep both items. What is inside is decided when you open it. If you trade it, the time that is left goes with it. A Golden Key does nothing for it and stays for your next chest.",
	function: TIME_CAPSULE_FUNCTION,
	image: "art/items/time-capsule.webp",
	legacyId: TIME_CAPSULE_ID,
	name: "Time Capsule",
	price: 5999,
	quality: "Rare",
	type: "Chest",
};

/** Adds the Time Capsule to the catalog when it is missing (1 when added). */
export function ensureTimeCapsuleItem(): Promise<number> {
	return ensureReleasedItems([TIME_CAPSULE]);
}
