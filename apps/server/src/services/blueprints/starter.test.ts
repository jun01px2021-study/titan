// The one-time starter blueprint (#1895, ./starter.ts): one for every player
// with a custom weapon, once, also when a run stops half way.
import { beforeEach, describe, expect, test } from "bun:test";
import { InventoryItemModel, mongoose, StoreItemModel } from "@hype/db";

import { makeUser, setupTestDb } from "../commerce/test-helpers";
import { grantItems } from "../inventory/items";
import { ensureWeaponKitItems } from "../inventory/weapon-kit-items";
import { giveStarterBlueprintsOnce, STARTER_BLUEPRINTS_ID } from "./starter";

setupTestDb("starter-blueprints");

const markers = () =>
	mongoose.connection.collection<{ _id: string }>("data_migrations");

beforeEach(async () => {
	await Promise.all([
		InventoryItemModel.deleteMany({}),
		StoreItemModel.deleteMany({}),
		markers().deleteMany({}),
	]);
});

type UserId = Awaited<ReturnType<typeof makeUser>>;

/** A player with this many custom weapons. */
async function player(weapons: number): Promise<UserId> {
	const userId = await makeUser();
	const def = await StoreItemModel.findOneAndUpdate(
		{ name: "Old Faithful" },
		{ $setOnInsert: { price: 0, quality: "Common", type: "Custom Weapon" } },
		{ returnDocument: "after", upsert: true }
	).orFail();
	const steamId = String(76_561_198_000_000_000n);
	const ids = await grantItems(
		{ steamId, userId },
		def._id,
		weapons,
		undefined,
		{ cause: { origin: "drop" } }
	);
	await InventoryItemModel.updateMany(
		{ _id: { $in: ids } },
		{ $set: { weapon: { classType: 6, defindex: 15, source: "robot" } } }
	);
	return userId;
}

async function blueprintsOf(userId: UserId): Promise<number> {
	const def = await StoreItemModel.findOne({ legacyId: 6100 }).orFail();
	return InventoryItemModel.countDocuments({ itemId: def._id, userId });
}

describe("giveStarterBlueprintsOnce", () => {
	test("gives one to every player with a custom weapon, once", async () => {
		await ensureWeaponKitItems();
		const one = await player(1);
		const many = await player(4);
		const none = await makeUser();
		expect(await giveStarterBlueprintsOnce()).toEqual({ given: 2, players: 2 });
		expect(await blueprintsOf(one)).toBe(1);
		expect(await blueprintsOf(many)).toBe(1);
		expect(await blueprintsOf(none)).toBe(0);
		const later = await player(1);
		expect(await giveStarterBlueprintsOnce()).toBeNull();
		expect(await blueprintsOf(later)).toBe(0);
	});

	test("goes on after a stop and gives nothing twice", async () => {
		await ensureWeaponKitItems();
		const first = await player(1);
		await giveStarterBlueprintsOnce();
		// As if the first run had stopped before its last marker.
		await markers().deleteOne({ _id: STARTER_BLUEPRINTS_ID });
		const second = await player(1);
		expect(await giveStarterBlueprintsOnce()).toEqual({ given: 1, players: 2 });
		expect(await blueprintsOf(first)).toBe(1);
		expect(await blueprintsOf(second)).toBe(1);
	});

	test("waits until the blueprint is in the catalog", async () => {
		const early = await player(1);
		expect(await giveStarterBlueprintsOnce()).toBeNull();
		await ensureWeaponKitItems();
		expect(await giveStarterBlueprintsOnce()).toEqual({ given: 1, players: 1 });
		expect(await blueprintsOf(early)).toBe(1);
	});
});
