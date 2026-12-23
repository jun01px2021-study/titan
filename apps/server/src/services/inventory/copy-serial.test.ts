// The serial an inventory read sends with a copy: the way to its history page
// (#1402). Single copies carry it in the list and the inspect view; grouped
// rows do not, and neither does a present for anyone but the player who wrapped
// it and still has it (its history page names the item inside).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
	InventoryItemModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";

import { clearTestDatabase, SERVER_TEST_DB_URL } from "../../testing/db";
import type { InventoryMode } from "./catalog";
import { inspectItem, listInventory } from "./queries";
import { grantItems } from "./testing";

const userId = new mongoose.Types.ObjectId();
const wrapperId = new mongoose.Types.ObjectId();
const viewer = { id: String(userId) };
const wrapper = { id: String(wrapperId) };
let rowId = "";
let serial = 0;

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await Promise.all(
		[StoreItemModel, InventoryItemModel, ProfileModel].map((m) =>
			m.createCollection().then(() => m.syncIndexes())
		)
	);
	const steamId = "76561197960265731";
	await ProfileModel.create({ steamId, userId });
	const item = await StoreItemModel.create({
		name: "Serial Item",
		quality: "Common",
		type: "Trail",
	});
	const [id] = await grantItems({ steamId, userId }, item._id);
	rowId = String(id);
	serial = (await InventoryItemModel.findById(id).lean())?.serial ?? 0;
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

const listed = async (mode: InventoryMode, by = viewer) => {
	const input = { limit: 20, mode, order: 3, page: 1 };
	return (await listInventory(userId, input, by)).items[0];
};

describe("the serial of a copy", () => {
	test("the list and the inspect view send it", async () => {
		expect(serial).toBeGreaterThan(0);
		expect((await listed("inspect"))?.serial).toBe(serial);
		expect((await inspectItem(rowId, null))?.item.serial).toBe(serial);
	});

	test("grouped rows have none", async () => {
		expect((await listed("group"))?.serial).toBeUndefined();
	});

	const wrapBy = (by: mongoose.Types.ObjectId) =>
		InventoryItemModel.updateOne(
			{ _id: rowId },
			{ $set: { wrap: { at: new Date(), by } } }
		);

	test("a present from someone else sends none, not to its wrapper either", async () => {
		await wrapBy(wrapperId);
		expect((await listed("inspect"))?.wrap?.self).toBe(false);
		expect((await listed("inspect"))?.serial).toBeUndefined();
		expect((await inspectItem(rowId, viewer))?.item.serial).toBeNull();
		expect((await inspectItem(rowId, null))?.item.serial).toBeNull();
		expect((await listed("inspect", wrapper))?.serial).toBeUndefined();
		expect((await inspectItem(rowId, wrapper))?.item.serial).toBeNull();
	});

	test("a present its wrapper still has sends it to them only", async () => {
		await wrapBy(userId);
		expect((await listed("inspect"))?.wrap?.self).toBe(true);
		expect((await listed("inspect"))?.serial).toBe(serial);
		expect((await inspectItem(rowId, viewer))?.item.serial).toBe(serial);
		expect((await listed("inspect", wrapper))?.serial).toBeUndefined();
		expect((await inspectItem(rowId, null))?.item.serial).toBeNull();
	});
});
