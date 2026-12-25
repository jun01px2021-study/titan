// What the Gift Wrap's own window lists (#2060): the copies `wrapItem` takes,
// and none it refuses.
import { expect, test } from "bun:test";
import { InventoryItemModel, LoadoutSlotModel, StoreItemModel } from "@hype/db";

import { wrapItem } from "./gift-wrap";
import { ensureGiftWrapItem, GIFT_WRAP_ID } from "./gift-wrap-item";
import { listWrappable } from "./gift-wrap-list";
import {
	giveCopy,
	makePlayer,
	makeStoreItem,
	type Player,
	setupHistoryDb,
} from "./history-test-helpers";

setupHistoryDb();

async function makeTrail(name: string, isTradable = true) {
	const item = await makeStoreItem({ name, type: "Trail" });
	await StoreItemModel.updateOne({ _id: item._id }, { $set: { isTradable } });
	return item;
}

async function giveGiftWrap(player: Player): Promise<string> {
	await ensureGiftWrapItem();
	const paper = await StoreItemModel.findOne({ legacyId: GIFT_WRAP_ID }).lean();
	if (!paper) {
		throw new Error("no Gift Wrap in the catalog");
	}
	return (await giveCopy(player, paper._id)).id;
}

const idsOf = async (player: Player) =>
	(await listWrappable(player)).map(({ id }) => id);

test("lists the free copies of the player, newest first, with their looks", async () => {
	const dana = await makePlayer("Dana");
	const kim = await makePlayer("Kim");
	const trail = await makeTrail("Party Trail");
	expect(await listWrappable(dana)).toEqual([]);
	const first = await giveCopy(dana, trail._id);
	const second = await giveCopy(dana, trail._id);
	await giveCopy(kim, trail._id);
	const items = await listWrappable(dana);
	expect(items.map(({ id }) => id)).toEqual([second.id, first.id]);
	expect(items[0]).toMatchObject({
		itemId: String(trail._id),
		name: "Party Trail",
		quality: "Rare",
		serial: second.serial,
		type: "Trail",
	});
});

test("leaves out what cannot be wrapped, and wrapping refuses the same", async () => {
	const dana = await makePlayer("Dana");
	const trail = await makeTrail("Party Trail");
	const wornTrail = await makeTrail("Worn Trail");
	const bound = await makeTrail("Bound Trail", false);

	const free = await giveCopy(dana, trail._id);
	const liked = await giveCopy(dana, trail._id);
	const worn = await giveCopy(dana, wornTrail._id);
	const untradable = await giveCopy(dana, bound._id);
	const giftWrap = await giveGiftWrap(dana);
	await giveGiftWrap(dana);
	await InventoryItemModel.updateOne(
		{ _id: liked.id },
		{ $set: { favourite: true } }
	);
	await LoadoutSlotModel.create({
		itemId: wornTrail._id,
		preset: 0,
		slot: 5,
		steamId: dana.steamId,
		userId: dana.userId,
	});

	expect(await idsOf(dana)).toEqual([free.id]);
	for (const id of [liked.id, worn.id, untradable.id, giftWrap]) {
		// biome-ignore lint/performance/noAwaitInLoops: one try after another
		await expect(wrapItem(dana, id)).rejects.toMatchObject({
			code: "NOT_WRAPPABLE",
		});
	}
	expect((await wrapItem(dana, free.id)).itemId).toBe(free.id);
	// A present is not wrapped again.
	expect(await idsOf(dana)).toEqual([]);
});
