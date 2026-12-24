// The weapon kits already in the catalog take their rendered pictures (#1896),
// and a picture staff chose stays.
//
// Run: bun test src/services/inventory/weapon-kit-items.test.ts (test env, see BRIEF)
import { beforeEach, describe, expect, test } from "bun:test";
import { StoreItemModel } from "@hype/db";

import { setupInventoryDatabase } from "./inventory.fixtures";
import {
	ensureWeaponKitItems,
	fixWeaponKitPictures,
	WEAPON_KIT_ITEMS,
} from "./weapon-kit-items";

const [REPAIR, REINFORCE] = WEAPON_KIT_ITEMS;

const pictureOf = async (legacyId: number | undefined) =>
	(await StoreItemModel.findOne({ legacyId }).lean())?.image;

setupInventoryDatabase();

beforeEach(async () => {
	await ensureWeaponKitItems();
});

describe("weapon kit pictures", () => {
	test("the first pictures give way to the new ones, once", async () => {
		await StoreItemModel.updateOne(
			{ legacyId: REPAIR?.legacyId },
			{ $set: { image: "art/items/weapon-repair-kit.svg" } }
		);
		await StoreItemModel.updateOne(
			{ legacyId: REINFORCE?.legacyId },
			{ $set: { image: "art/items/weapon-reinforcement-kit.svg" } }
		);
		expect(await fixWeaponKitPictures()).toBe(2);
		expect(await pictureOf(REPAIR?.legacyId)).toBe(REPAIR?.image);
		expect(await pictureOf(REINFORCE?.legacyId)).toBe(REINFORCE?.image);
		expect(await fixWeaponKitPictures()).toBe(0);
	});

	test("a picture staff chose stays", async () => {
		const image = "https://titan.tf/uploads/kit.png";
		await StoreItemModel.updateOne(
			{ legacyId: REPAIR?.legacyId },
			{ $set: { image } }
		);
		expect(await fixWeaponKitPictures()).toBe(0);
		expect(await pictureOf(REPAIR?.legacyId)).toBe(image);
	});
});
