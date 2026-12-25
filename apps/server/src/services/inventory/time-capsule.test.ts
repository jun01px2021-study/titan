// Time Capsule (#935): sealed for 7 days on the server's clock, then opened once
// for two items in one transaction. The time goes with the copy.
import { beforeEach, describe, expect, test } from "bun:test";

import {
	BANK_COPY_FIELDS,
	InventoryItemModel,
	ITEM_COPY_FIELDS,
	mongoose,
	ProfileModel,
} from "@hype/db";
import { listChests, nextChestIds } from "./chest-list";
import { openChest } from "./chests";
import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import { ownCopy } from "./own-copy";
import { grantItems } from "./testing";
import {
	CAPSULE_DAYS,
	capsuleMark,
	capsuleOpensAt,
	isSealed,
	TIME_CAPSULE_FUNCTION,
	TIME_CAPSULE_ID,
} from "./time-capsule";
import { TIME_CAPSULE } from "./time-capsule-item";

setupInventoryDatabase();

const WEEK_MS = CAPSULE_DAYS * 86_400_000;

type StoreItemRow = Awaited<ReturnType<typeof makeItem>>;
let capsule: StoreItemRow;
let prizes: StoreItemRow[];

beforeEach(async () => {
	capsule = await makeItem({
		function: TIME_CAPSULE_FUNCTION,
		legacyId: TIME_CAPSULE_ID,
		name: "Time Capsule",
		price: TIME_CAPSULE.price,
		quality: "Rare",
		type: "Chest",
	});
	// One item of each rarity it can give, so no roll finds an empty pool.
	prizes = [
		await makeItem({
			function: "",
			name: "Rare prize",
			price: 100,
			quality: "Rare",
		}),
		await makeItem({
			function: "",
			name: "Epic prize",
			price: 500,
			quality: "Epic",
		}),
	];
});

/** A capsule of the owner; `ready` moves its time into the past. */
async function own(ready = false) {
	const [id] = await grantItems(currentOwner(), capsule._id);
	if (ready) {
		await InventoryItemModel.updateOne(
			{ _id: id },
			{ $set: { opensAt: new Date(Date.now() - 1000) } }
		);
	}
	return id as mongoose.Types.ObjectId;
}

const copiesOf = (items: StoreItemRow[]) =>
	InventoryItemModel.countDocuments({
		itemId: { $in: items.map((item) => item._id) },
		userId: currentOwner().userId,
	});

describe("the time", () => {
	const at = new Date("2026-01-01T00:00:00.000Z");
	const opens = new Date("2026-01-08T00:00:00.000Z");

	test("only a Time Capsule gets one, 7 days ahead", () => {
		expect(capsuleMark(TIME_CAPSULE_FUNCTION, at)).toEqual({ opensAt: opens });
		expect(capsuleMark("Chest", at)).toEqual({});
		expect(capsuleMark(null, at)).toEqual({});
	});

	test("sealed until then, and a copy without the time counts from its making", () => {
		const _id = mongoose.Types.ObjectId.createFromTime(at.getTime() / 1000);
		expect(capsuleOpensAt(TIME_CAPSULE_FUNCTION, { _id })).toEqual(opens);
		expect(capsuleOpensAt("Chest", { _id, opensAt: opens })).toBeNull();
		const early = new Date(opens.getTime() - 1);
		expect(isSealed(TIME_CAPSULE_FUNCTION, { _id }, early)).toBe(true);
		expect(isSealed(TIME_CAPSULE_FUNCTION, { _id }, opens)).toBe(false);
		expect(isSealed("Chest", { _id }, at)).toBe(false);
	});

	test("goes with the copy when it changes hands or is held", () => {
		expect(ITEM_COPY_FIELDS).toContain("opensAt");
		expect(BANK_COPY_FIELDS).toContain("opensAt");
	});
});

describe("opening (#935)", () => {
	test("a new one is sealed: refused, kept, and not a chest to open", async () => {
		const owner = currentOwner();
		const id = await own();
		const row = await InventoryItemModel.findById(id).lean();
		const left = (row?.opensAt?.getTime() ?? 0) - Date.now();
		expect(left).toBeGreaterThan(WEEK_MS - 60_000);
		expect(left).toBeLessThanOrEqual(WEEK_MS);

		await expect(openChest(owner, id)).rejects.toMatchObject({
			code: "CAPSULE_SEALED",
		});
		expect(await copiesOf([capsule])).toBe(1);
		expect(await copiesOf(prizes)).toBe(0);

		const list = await listChests(owner.userId);
		expect(list.kinds).toEqual([]);
		expect(list.items.map((item) => item.opensAt)).toEqual([
			row?.opensAt?.toISOString(),
		]);
		expect(await nextChestIds(owner.userId, 5)).toEqual([]);
		const userId = owner.userId as mongoose.Types.ObjectId;
		expect(await ownCopy(capsule, userId)).toEqual({
			action: null,
			id: String(id),
		});
	});

	test("after its time it gives two items and is used up", async () => {
		const owner = currentOwner();
		const id = await own(true);
		expect(await nextChestIds(owner.userId, 5)).toEqual([String(id)]);

		const opened = await openChest(owner, id);
		const names = prizes.map((item) => item.name);
		expect(names).toContain(opened.item.name);
		expect(names).toContain(opened.bonus?.item.name as string);
		expect(opened.bonus?.inventoryId).not.toBe(opened.inventoryId);
		expect(await copiesOf(prizes)).toBe(2);
		expect(await copiesOf([capsule])).toBe(0);
	});

	test("both items keep the shop resale rule of the capsule", async () => {
		const owner = currentOwner();
		const id = await own(true);
		await InventoryItemModel.updateOne(
			{ _id: id },
			{ $set: { noResale: true } }
		);
		const opened = await openChest(owner, id);
		const rows = await InventoryItemModel.find({
			_id: { $in: [opened.inventoryId, opened.bonus?.inventoryId] },
		}).lean();
		expect(rows.map((row) => row.noResale)).toEqual([true, true]);
	});

	test("never twice, also when pressed twice at once", async () => {
		const owner = currentOwner();
		const id = await own(true);
		const both = await Promise.allSettled([
			openChest(owner, id),
			openChest(owner, id),
		]);
		expect(both.filter((one) => one.status === "fulfilled")).toHaveLength(1);
		await expect(openChest(owner, id)).rejects.toMatchObject({
			code: "ITEM_NOT_FOUND",
		});
		expect(await copiesOf(prizes)).toBe(2);
	});

	test("a waiting Golden Key stays for the next chest", async () => {
		const owner = currentOwner();
		await ProfileModel.updateOne(
			{ userId: owner.userId },
			{ $set: { goldenKeyAt: new Date() } }
		);
		const opened = await openChest(owner, await own(true));
		expect(opened.goldenKey).toBeNull();
		const profile = await ProfileModel.findOne({ userId: owner.userId }).lean();
		expect(profile?.goldenKeyAt).toBeTruthy();
	});
});
