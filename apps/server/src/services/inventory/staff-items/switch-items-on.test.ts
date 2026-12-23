// The one-time job that turns the trade switches of eight shop items on
// (#530, ./switch-items-on.ts): only those eight, once, with a history row
// each; a switch turned off afterwards stays off.
// Requires the local replica set: bun test apps/server/src/services/inventory
import { describe, expect, test } from "bun:test";
import {
	mongoose,
	StoreItemChangeModel,
	StoreItemModel,
	UserModel,
} from "@hype/db";

import { makePlayer, setupHistoryDb } from "../history-test-helpers";
import { grantItems } from "../testing";
import {
	SWITCH_ITEMS_ON_ID,
	SWITCH_ITEMS_ON_REASON,
	SWITCH_ON_ITEMS,
	switchItemsOnOnce,
} from "./switch-items-on";

setupHistoryDb();

const OFF = { isGiftable: false, isMarketable: false, isTradable: false };
const ON = { isGiftable: true, isMarketable: true, isTradable: true };

const makeRoot = () =>
	UserModel.create({
		email: "owner@steam.invalid",
		name: "Owner",
		role: "root",
		steamId: "76561198000000530",
	});

const makeOff = (fields: Record<string, unknown>) =>
	StoreItemModel.create({ price: 42_000, quality: "Rare", ...OFF, ...fields });

const makeListed = () => Promise.all(SWITCH_ON_ITEMS.map(makeOff));

const switchesOf = async (id: unknown) => {
	const doc = await StoreItemModel.findById(id).lean();
	return {
		isGiftable: doc?.isGiftable,
		isMarketable: doc?.isMarketable,
		isTradable: doc?.isTradable,
	};
};

describe("switchItemsOnOnce", () => {
	test("turns the eight on, each with a history row, and leaves the rest", async () => {
		const root = await makeRoot();
		const items = await makeListed();
		const reward = await makeOff({
			name: "Name Tag: Centurion",
			price: 0,
			type: "Limited Name Tag",
		});
		const otherType = await makeOff({ name: "pepega", type: "Name Tag" });
		const player = await makePlayer("holder");
		await grantItems(player, String(items[0]?._id), 1);

		const report = await switchItemsOnOnce();
		expect(report).toEqual({
			changed: SWITCH_ON_ITEMS.map((item) => item.name),
			done: true,
			skipped: [],
		});
		for (const item of items) {
			// biome-ignore lint/performance/noAwaitInLoops: eight items in a test
			expect(await switchesOf(item._id)).toEqual(ON);
		}
		expect(await switchesOf(reward._id)).toEqual(OFF);
		expect(await switchesOf(otherType._id)).toEqual(OFF);

		const rows = await StoreItemChangeModel.find({}).lean();
		expect(rows).toHaveLength(SWITCH_ON_ITEMS.length);
		const row = rows.find((r) => String(r.itemId) === String(items[0]?._id));
		expect(row).toMatchObject({
			action: "edit",
			ownedCopies: 1,
			ownedPlayers: 1,
			reason: SWITCH_ITEMS_ON_REASON,
		});
		expect(String(row?.actorId)).toBe(String(root._id));
		expect<unknown>(row?.changes).toEqual([
			{ after: true, before: false, field: "isGiftable" },
			{ after: true, before: false, field: "isMarketable" },
			{ after: true, before: false, field: "isTradable" },
		]);
	});

	test("runs once: a switch turned off afterwards stays off", async () => {
		await makeRoot();
		const [first] = await makeListed();
		await switchItemsOnOnce();
		await StoreItemModel.updateOne({ _id: first?._id }, { $set: OFF });
		expect(await switchItemsOnOnce()).toBeNull();
		expect(await switchesOf(first?._id)).toEqual(OFF);
		expect(await StoreItemChangeModel.countDocuments({})).toBe(
			SWITCH_ON_ITEMS.length
		);
	});

	test("leaves a double, retired, free or half-open item alone, and says so", async () => {
		await makeRoot();
		const items = await makeListed();
		const [double, retired, free, open] = items;
		await makeOff({ name: double?.name, type: double?.type });
		await StoreItemModel.updateOne(
			{ _id: retired?._id },
			{ $set: { retiredAt: new Date() } }
		);
		await StoreItemModel.updateOne({ _id: free?._id }, { $set: { price: 0 } });
		await StoreItemModel.updateOne(
			{ _id: open?._id },
			{ $set: { isGiftable: true } }
		);
		await StoreItemModel.deleteOne({ _id: items[4]?._id });

		const report = await switchItemsOnOnce();
		expect(report?.skipped.map((s) => s.why)).toEqual([
			"2 items have this name",
			"retired",
			"not in the shop",
			"a switch is on already",
			"not found",
		]);
		expect(report?.changed).toHaveLength(3);
		expect(await switchesOf(double?._id)).toEqual(OFF);
		expect(await switchesOf(retired?._id)).toEqual(OFF);
		expect(await switchesOf(free?._id)).toEqual(OFF);
		expect(await switchesOf(open?._id)).toEqual({ ...OFF, isGiftable: true });
	});

	test("waits for a staff account to name", async () => {
		const [first] = await makeListed();
		expect(await switchItemsOnOnce()).toEqual({
			changed: [],
			done: false,
			skipped: [],
		});
		expect(await switchesOf(first?._id)).toEqual(OFF);
		expect(
			await mongoose.connection
				.collection<{ _id: string }>("data_migrations")
				.countDocuments({ _id: SWITCH_ITEMS_ON_ID })
		).toBe(0);
	});
});
