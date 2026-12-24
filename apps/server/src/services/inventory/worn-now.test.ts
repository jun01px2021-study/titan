// What "equipped" means (#1899): a copy in a loadout of any preset. A copy
// that was taken off is free again, although it remembers its slot.
import { describe, expect, test } from "bun:test";
import type { ItemUseKind } from "@hype/contracts/item-details";
import { weaponSlotId } from "@hype/contracts/weapon-loadout";
import { InventoryItemModel, LoadoutSlotModel, StoreItemModel } from "@hype/db";

import { giftWrapState, wrapItem } from "./gift-wrap";
import { ensureGiftWrapItem, GIFT_WRAP_ID } from "./gift-wrap-item";
import {
	giveCopy,
	makePlayer,
	makeStoreItem,
	type Player,
	setupHistoryDb,
} from "./history-test-helpers";
import { detailsOfSerial } from "./item-details";
import { clearPreset, equipItem, unequipSlot } from "./loadout";
import { inspectItem } from "./queries";
import { wornCopyIds } from "./worn-now";

setupHistoryDb();

const TRAIL_SLOT = 16;
const OTHER_PRESET = 5;
const EQUIPPED = "Equipped items cannot be given. Unequip it first.";

/** A tradable trail of `player`. */
async function trailOf(player: Player) {
	const item = await makeStoreItem({ name: "Party Trail", type: "Trail" });
	await StoreItemModel.updateOne(
		{ _id: item._id },
		{ $set: { isTradable: true } }
	);
	return { item, ...(await giveCopy(player, item._id)) };
}

async function giveWrap(player: Player) {
	await ensureGiftWrapItem();
	const paper = await StoreItemModel.findOne({ legacyId: GIFT_WRAP_ID }).lean();
	if (!paper) {
		throw new Error("no Gift Wrap in the catalog");
	}
	await giveCopy(player, paper._id);
}

const wornBy = async (player: Player) => [
	...(await wornCopyIds(player.userId)),
];

const blockedOf = async (player: Player, id: string) =>
	(await giftWrapState(player, id, null)).blocked;

describe("a copy that was equipped once", () => {
	test("is refused while it is worn in any preset, and wrapped after it is taken off", async () => {
		const dana = await makePlayer("Dana");
		await giveWrap(dana);
		const { id } = await trailOf(dana);
		await equipItem(dana, id, 0, TRAIL_SLOT);
		await equipItem(dana, id, OTHER_PRESET, TRAIL_SLOT);
		expect(await wornBy(dana)).toEqual([id]);

		await unequipSlot(dana, 0, TRAIL_SLOT);
		expect(await blockedOf(dana, id)).toBe(EQUIPPED);
		await expect(wrapItem(dana, id)).rejects.toMatchObject({
			code: "NOT_WRAPPABLE",
		});

		await unequipSlot(dana, OTHER_PRESET, TRAIL_SLOT);
		expect(await wornBy(dana)).toEqual([]);
		// It still knows where its next equip goes.
		const copy = await InventoryItemModel.findById(id).lean();
		expect(copy?.loadoutSlot).toBe(TRAIL_SLOT);
		expect(await blockedOf(dana, id)).toBeNull();
		await wrapItem(dana, id);
	});

	test("emptying the preset takes it off", async () => {
		const dana = await makePlayer("Dana");
		const { id } = await trailOf(dana);
		await equipItem(dana, id, OTHER_PRESET, TRAIL_SLOT);
		await clearPreset(dana, OTHER_PRESET);
		expect(await wornBy(dana)).toEqual([]);
		expect(await blockedOf(dana, id)).toBeNull();
	});

	test("the item page says so only while it is worn, and only to its owner", async () => {
		const dana = await makePlayer("Dana");
		const { id, serial } = await trailOf(dana);
		const viewer = { id: String(dana.userId), role: "user" };
		const notes = async (by: typeof viewer | null) => {
			const both = [
				await detailsOfSerial(serial, by),
				(await inspectItem(id, by))?.details,
			];
			const kind: ItemUseKind = "gift";
			return both.map(
				(details) => details?.uses.find((use) => use.kind === kind)?.note
			);
		};
		await equipItem(dana, id, 0, TRAIL_SLOT);
		const note = "Equipped: unequip it first.";
		expect(await notes(viewer)).toEqual([note, note]);
		expect(await notes(null)).toEqual([null, null]);
		await unequipSlot(dana, 0, TRAIL_SLOT);
		expect(await notes(viewer)).toEqual([null, null]);
	});
});

describe("which of several copies is worn", () => {
	test("the picked one, else the one that stands in for it", async () => {
		const dana = await makePlayer("Dana");
		const { id: first, item } = await trailOf(dana);
		const { id: second } = await giveCopy(dana, item._id);
		await equipItem(dana, second, 0, TRAIL_SLOT);
		expect(await wornBy(dana)).toEqual([second]);
		// A row from before the loadout kept the copy: the first one is worn.
		await LoadoutSlotModel.updateOne(
			{ userId: dana.userId },
			{ $unset: { inventoryId: 1 } }
		);
		expect(await wornBy(dana)).toEqual([first]);
		await InventoryItemModel.updateOne(
			{ _id: second },
			{ $set: { unusual: 13 } }
		);
		expect(await wornBy(dana)).toEqual([second]);
	});

	test("a weapon slot holds the picked weapon or none", async () => {
		const dana = await makePlayer("Dana");
		const { id, item } = await trailOf(dana);
		const gone = await giveCopy(dana, item._id);
		const row = { itemId: item._id, slot: weaponSlotId(1, 0) };
		await LoadoutSlotModel.create({
			...row,
			inventoryId: gone.id,
			userId: dana.userId,
		});
		expect(await wornBy(dana)).toEqual([gone.id]);
		await InventoryItemModel.deleteOne({ _id: gone.id });
		expect(await wornBy(dana)).toEqual([]);
		expect(await blockedOf(dana, id)).toBeNull();
	});
});
