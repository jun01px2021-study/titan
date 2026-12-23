// Weapons kept before #1656 get their rarity from their stats, once.
//
// Run: bun test src/services/game/items/weapon-rarities.test.ts (test env, see BRIEF)
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { InventoryItemModel, mongoose, StoreItemModel } from "@hype/db";
import { KEPT_WEAPON_ITEM_TYPE } from "@hype/game-contract";

import { clearGameDb, setupGameTests } from "../testing/setup";
import { rateKeptWeapons } from "./weapon-rarities";

const NAME = "Giant Heavy's Minigun";

beforeAll(async () => {
	await setupGameTests(["StoreItem"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/** An old definition (Epic, as every giant's was) with a copy per damage. */
async function kept(...damages: number[]) {
	const def = await StoreItemModel.create({
		name: NAME,
		quality: "Epic",
		type: KEPT_WEAPON_ITEM_TYPE,
		weaponKey: `giant:15:${NAME}`,
	});
	await InventoryItemModel.create(
		damages.map((value) => ({
			itemId: def._id,
			userId: new mongoose.Types.ObjectId(),
			weapon: {
				attrs: [{ id: 2, value }],
				classType: 6,
				defindex: 15,
				entityClass: "tf_weapon_minigun",
				slot: 0,
				source: "giant" as const,
				title: NAME,
			},
		}))
	);
	return def._id;
}

const rarities = async () =>
	(await InventoryItemModel.find({}).lean()).map((c) => c.weapon?.rarity);

describe("rateKeptWeapons", () => {
	test("a dry run changes nothing", async () => {
		const id = await kept(2);
		expect(await rateKeptWeapons(false)).toEqual([
			{ copies: 1, left: null, name: NAME, now: "Rare", was: "Epic" },
		]);
		expect((await StoreItemModel.findById(id).lean())?.quality).toBe("Epic");
		expect(await rarities()).toEqual([undefined]);
	});

	test("rates the definition and its copies; a second run finds the same", async () => {
		const id = await kept(2, 2);
		await rateKeptWeapons(true);
		expect(await StoreItemModel.findById(id).lean()).toMatchObject({
			quality: "Rare",
			weaponKey: `giant:15:${NAME}:Rare`,
		});
		expect(await rarities()).toEqual(["Rare", "Rare"]);
		expect(await rateKeptWeapons(true)).toEqual([
			{ copies: 2, left: null, name: NAME, now: "Rare", was: "Rare" },
		]);
	});

	test("leaves a definition whose copies differ", async () => {
		await kept(1, 2);
		expect(await rateKeptWeapons(true)).toMatchObject([
			{ copies: 2, left: "its copies have different rarities" },
		]);
		expect(await rarities()).toEqual([undefined, undefined]);
	});
});
