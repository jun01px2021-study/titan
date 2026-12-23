// A robot head and a custom weapon made before #1718, once their flags are on:
// each is traded, given as a gift, and listed and sold. The refusals of a
// broken weapon are in ./listings.test.ts and ./trades.test.ts.
// Requires the local replica set: bun test apps/server/src/services/market
import { describe, expect, test } from "bun:test";
import { InventoryItemModel, StoreItemModel } from "@hype/db";
import {
	KEPT_WEAPON_ITEM_TYPE,
	ROBOT_HEAD_ITEM_TYPE,
} from "@hype/game-contract";

import { openKeptItems } from "../game/items/kept-trade-flags";
import { buyListing, createListing } from "./listings";
import {
	giveItem,
	giveWeapon,
	makeItem,
	makeTrader,
	offerInput,
	setupMarketDatabase,
} from "./market.fixtures";
import { getOrCreateSecret } from "./trade-partner";
import { acceptOffer, sendOffer } from "./trades";

setupMarketDatabase();

describe("robot heads and custom weapons players already own (#1718)", () => {
	for (const [type, give] of [
		[ROBOT_HEAD_ITEM_TYPE, giveItem],
		[KEPT_WEAPON_ITEM_TYPE, giveWeapon],
	] as const) {
		test(`${type}: traded, given and sold`, async () => {
			const alice = await makeTrader("alice");
			const bob = await makeTrader("bob", { credits: 5000 });
			const secret = await getOrCreateSecret(bob.userId);
			const def = await StoreItemModel.create({
				isGiftable: false,
				isMarketable: false,
				isTradable: false,
				name: `An old ${type}`,
				quality: "Epic",
				type,
			});
			const hat = await makeItem();
			const [swapped, given, listed, bobsHat] = await Promise.all([
				give(alice, def._id),
				give(alice, def._id),
				give(alice, def._id),
				giveItem(bob, hat._id),
			]);
			await openKeptItems(true);

			const swap = await sendOffer(
				alice,
				offerInput(bob, secret, {
					myItems: [String(swapped._id)],
					theirItems: [String(bobsHat._id)],
				})
			);
			await acceptOffer(bob, swap.id);
			const gift = await sendOffer(
				alice,
				offerInput(bob, secret, { gift: true, myItems: [String(given._id)] })
			);
			await acceptOffer(bob, gift.id);
			const listing = await createListing(alice, listed._id, 500);
			await buyListing(bob, listing.id);

			const owned = (userId: typeof bob.userId, itemId: typeof def._id) =>
				InventoryItemModel.countDocuments({ itemId, userId });
			expect(await owned(bob.userId, def._id)).toBe(3);
			expect(await owned(alice.userId, def._id)).toBe(0);
			expect(await owned(alice.userId, hat._id)).toBe(1);
		});
	}
});
