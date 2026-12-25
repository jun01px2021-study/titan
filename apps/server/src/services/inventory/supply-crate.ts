// The supply crate a crafted trading card set turns into. What is in it
// follows from the set's size: packages/contracts card-crate (#2038).
import { cardCrate } from "@hype/contracts/card-crate";
import type { CraftReward } from "@hype/contracts/inventory";
import { randomInt } from "@hype/db/lib/fair";

import type { MadeFrom } from "../market/item-hold";
import {
	DROP_EXCLUDED_FUNCTION_RE,
	SUPPLY_EXCLUSIVE_RANGE,
	toItemDefView,
} from "./catalog";
import { poolOf } from "./drop-pool";
import { InventoryError } from "./errors";
import { itemRefs, recordUnboxed } from "./found";
import { inventoryCopies, withCopy } from "./item-copies";
import {
	type ClientSession,
	grantItems,
	type Owner,
	pickRandomItem,
} from "./items";
import { droppableFilter } from "./variants";

/**
 * The supply crate of a set of `cards` cards, granted to the owner.
 * `from`: the hold and the shop rule of its rewards.
 */
export async function openSupplyCrate(
	owner: Owner,
	cards: number,
	session: ClientSession,
	from: MadeFrom = {}
): Promise<CraftReward[]> {
	const rewards: CraftReward[] = [];
	// Slot -> the copy of a slot that gave one copy.
	const single = new Map<number, string>();
	const rolls = cardCrate(cards).flatMap((of) =>
		Array.from({ length: of.rewards }, () => of)
	);
	for (const [index, { max, min, rarity }] of rolls.entries()) {
		// biome-ignore lint/performance/noAwaitInLoops: sequential writes on one transaction session
		const reward = await pickRandomItem(
			poolOf(
				{
					$or: [
						{
							function: { $not: DROP_EXCLUDED_FUNCTION_RE },
							price: { $gt: 0 },
						},
						{
							legacyId: {
								$gte: SUPPLY_EXCLUSIVE_RANGE[0],
								$lte: SUPPLY_EXCLUSIVE_RANGE[1],
							},
						},
					],
					quality: rarity,
					...droppableFilter(),
				},
				from
			),
			session
		);
		if (!reward) {
			throw new InventoryError(
				400,
				"CRATE_EMPTY",
				"The supply crate has no possible contents right now. Nothing was consumed."
			);
		}
		const quantity = randomInt(min, max + 1);
		const ids = await grantItems(owner, reward._id, quantity, session, {
			cause: { activity: "card-set", origin: "craft" },
			...from,
		});
		await recordUnboxed(owner, itemRefs(ids, reward._id), "web", session);
		const slot = index + 1;
		if (ids.length === 1) {
			single.set(slot, String(ids[0]));
		}
		rewards.push({ item: toItemDefView(reward), quantity, slot });
	}
	const copies = await inventoryCopies(
		[...single.values()],
		owner.userId,
		session
	);
	return rewards.map((reward) => ({
		...reward,
		item: withCopy(reward.item, copies.get(single.get(reward.slot) ?? "")),
	}));
}
