// Basket of Eggs and Stack of Chests gifts given before #1106: the backfill
// makes each kept grant to another player the giver's gift (the copy's origin
// and its drops feed row), leaves the giver's own find alone, runs once,
// and can be undone.
import { describe, expect, test } from "bun:test";
import type { ItemActivity } from "@hype/contracts/item-source";
import {
	FoundEntryModel,
	InventoryItemModel,
	ItemDropModel,
	ItemHistoryModel,
	mongoose,
} from "@hype/db";

import {
	BASKET_GIFT_BACKFILL_ID,
	backfillBasketGifts,
	revertBasketGiftBackfill,
} from "./basket-gift-backfill";
import {
	makePlayer,
	makeStoreItem,
	type Player,
	setupHistoryDb,
} from "./history-test-helpers";
import { grantItems } from "./items";

setupHistoryDb();

/** A grant of the server-wide consumable, recorded as before the fix. */
async function oldGrant(
	to: Player,
	itemId: mongoose.Types.ObjectId,
	activity: ItemActivity,
	from?: Player
) {
	const [rowId] = await grantItems(to, itemId, 1, undefined, {
		cause: {
			activity,
			origin: "drop",
			ref: { id: String(new mongoose.Types.ObjectId()), type: "GameEvent" },
		},
	});
	if (!rowId) {
		throw new Error("not granted");
	}
	await FoundEntryModel.create({
		...(from ? { from: { name: from.name, userId: from.userId } } : {}),
		method: from ? "gift" : "crate",
		ref: { id: String(rowId), kind: "item" },
		steamId: to.steamId,
		userId: to.userId,
	});
	const row = await InventoryItemModel.findById(rowId).lean();
	return Number(row?.serial);
}

interface Seen {
	drop: { activity?: string; gift?: { via?: string }; how: string } | null;
	history: { actorId?: unknown; origin?: string; userIds: unknown[] } | null;
	origin: { giverId?: unknown; kind: string; via?: string } | null;
}

/** What the copy, its first history entry and its feed row say now. */
async function seen(serial: number): Promise<Seen> {
	const [copy, history, drop] = await Promise.all([
		InventoryItemModel.findOne({ serial }).lean<{ origin?: Seen["origin"] }>(),
		ItemHistoryModel.findOne({ seq: 0, serial }).lean<Seen["history"]>(),
		ItemDropModel.findOne({ serial }).lean<Seen["drop"]>(),
	]);
	return { drop, history, origin: copy?.origin ?? null };
}

describe("basket gift backfill", () => {
	test("turns kept egg and chest grants to others into the giver's gifts, once, and reverts", async () => {
		const giver = await makePlayer("giver");
		const kid = await makePlayer("kid");
		const pal = await makePlayer("pal");
		const egg = await makeStoreItem({ legacyId: 3686, quality: "Common" });
		const chest = await makeStoreItem({
			legacyId: 9_999_001,
			quality: "Common",
		});
		const eggGift = await oldGrant(kid, egg._id, "basket-of-eggs", giver);
		const chestGift = await oldGrant(pal, chest._id, "stack-of-chests", giver);
		const own = await oldGrant(giver, egg._id, "basket-of-eggs");

		expect(await backfillBasketGifts()).toEqual({
			drops: 2,
			found: 2,
			gifts: 2,
			held: 0,
			inventory: 2,
		});
		const g = String(giver.userId);
		const egged = await seen(eggGift);
		expect(egged.origin).toMatchObject({ kind: "gift", via: "basket-of-eggs" });
		expect(String(egged.origin?.giverId)).toBe(g);
		// The item history is append-only: its entry is left as it was.
		expect(egged.history?.origin).toBe("drop");
		expect(egged.history?.actorId).toBeUndefined();
		expect(egged.drop?.how).toBe("gift");
		expect(egged.drop?.activity).toBeUndefined();
		expect(egged.drop?.gift).toMatchObject({ via: "basket-of-eggs" });
		expect((await seen(chestGift)).origin).toMatchObject({
			kind: "gift",
			via: "stack-of-chests",
		});
		// The giver's own egg is their find.
		const mine = await seen(own);
		expect(mine.origin).toBeNull();
		expect(mine.drop?.how).toBe("drop");
		expect(mine.history?.origin).toBe("drop");

		// Once: the marker makes a second run a single read.
		expect(await backfillBasketGifts()).toBeNull();
		expect(
			await mongoose.connection
				.collection("data_migrations")
				.countDocuments({ _id: BASKET_GIFT_BACKFILL_ID as never })
		).toBe(1);

		// Reversible: copies and feed rows are as they were.
		expect(await revertBasketGiftBackfill()).toBe(4);
		const back = await seen(eggGift);
		expect(back.origin).toBeNull();
		expect(back.drop).toMatchObject({
			activity: "basket-of-eggs",
			how: "drop",
		});
		expect(back.drop?.gift).toBeUndefined();
	});
});
