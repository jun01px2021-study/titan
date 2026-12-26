// Mini hats in the Loadout (#1998): three on the pet and three on the
// buildings, one copy never in two places, an Unusual copy with its own effect,
// and what a trade does to a worn one.
//
// Run: bun test src/services/inventory/mini-hats.test.ts
import { beforeEach, describe, expect, test } from "bun:test";
import {
	BUILDING_HAT_SLOT_IDS,
	MINI_HAT_ITEM_TYPE,
	MINI_HAT_LIMIT,
	MINI_HAT_SLOT_IDS,
	PET_HAT_SLOT_IDS,
} from "@hype/contracts/mini-hats";
import { InventoryItemModel, LoadoutSlotModel } from "@hype/db";
import { LOADOUT_SLOTS, LoadoutSectionSchema } from "@hype/game-contract";

import { loadLoadoutSection } from "../game/items/loadout-section";
import { acceptOffer } from "../market/trades";
import {
	actor,
	giveCopy,
	makePlayer,
	makeStoreItem,
	type Player,
	rowIdOf,
	sendTrade,
	setupHistoryDb,
} from "./history-test-helpers";
import { equipItem, pruneLoadout, randomizeSlot, unequipSlot } from "./loadout";
import { loadoutOptions } from "./loadout-options";
import { getLoadoutSlot } from "./loadout-read";

setupHistoryDb();

const [PET_1, PET_2] = PET_HAT_SLOT_IDS;
const [BUILDING_1] = BUILDING_HAT_SLOT_IDS;
/** No loadout slot has this number. */
const NO_SLOT = 9999;
/** An effect a hat of TF2 has, and what the game reads of it. */
const BURNING = { id: 13, read: "hat superrare_burning1" };

let player: Player;

beforeEach(async () => {
	player = await makePlayer("holder");
});

const makeHat = (slug = "dueler") =>
	makeStoreItem({
		function: slug,
		name: `${MINI_HAT_ITEM_TYPE}: ${slug}`,
		type: MINI_HAT_ITEM_TYPE,
	});

async function giveHat(slug?: string) {
	const item = await makeHat(slug);
	return { ...(await giveCopy(player, item._id)), itemId: item._id };
}

const makeUnusual = (id: string) =>
	InventoryItemModel.updateOne({ _id: id }, { $set: { unusual: BURNING.id } });

/** The hat slots of a preset as the game reads them, by slot key. */
async function gameHats(who = player, preset = 0) {
	const section = await loadLoadoutSection({
		profile: { gameSettings: { loadoutPreset: preset } } as never,
		userId: who.userId,
	});
	const { slots } = LoadoutSectionSchema.parse(section);
	return Object.fromEntries(
		Object.entries(slots).filter(([key]) =>
			MINI_HAT_SLOT_IDS.includes(LOADOUT_SLOTS[key]?.id ?? 0)
		)
	);
}

describe("equipping", () => {
	test("up to three on the pet and three on the buildings", async () => {
		const item = await makeHat();
		for (const slot of MINI_HAT_SLOT_IDS) {
			// biome-ignore lint/performance/noAwaitInLoops: one change after the other
			const { id } = await giveCopy(player, item._id);
			await equipItem(player, id, 0, slot);
		}
		const hats = await gameHats();
		expect(Object.keys(hats).sort()).toEqual([
			"buildinghat1",
			"buildinghat2",
			"buildinghat3",
			"pethat1",
			"pethat2",
			"pethat3",
		]);
		expect(hats.pethat1).toMatchObject({
			function: "dueler",
			type: MINI_HAT_ITEM_TYPE,
		});
		const { id } = await giveCopy(player, item._id);
		await expect(equipItem(player, id, 0, NO_SLOT)).rejects.toMatchObject({
			code: "INVALID_SLOT",
		});
		expect(MINI_HAT_SLOT_IDS).toHaveLength(2 * MINI_HAT_LIMIT);
	});

	test("one copy is never in two slots of a preset", async () => {
		const { id } = await giveHat();
		expect((await equipItem(player, id, 0, PET_1)).movedFrom).toBeNull();
		expect((await equipItem(player, id, 0, BUILDING_1)).movedFrom).toBe(PET_1);
		expect(Object.keys(await gameHats())).toEqual(["buildinghat1"]);
		expect((await equipItem(player, id, 0, PET_2)).movedFrom).toBe(BUILDING_1);
		expect(Object.keys(await gameHats())).toEqual(["pethat2"]);
		// Every preset is a set of its own.
		await equipItem(player, id, 1, PET_1);
		expect(Object.keys(await gameHats())).toEqual(["pethat2"]);
		expect(Object.keys(await gameHats(player, 1))).toEqual(["pethat1"]);
	});

	test("two copies of one hat are two hats, and two tiles to pick", async () => {
		const item = await makeHat();
		const first = await giveCopy(player, item._id);
		const second = await giveCopy(player, item._id);
		await equipItem(player, first.id, 0, PET_1);
		await equipItem(player, second.id, 0, PET_2);
		expect(Object.keys(await gameHats()).sort()).toEqual([
			"pethat1",
			"pethat2",
		]);
		const tiles = await loadoutOptions(player.userId, MINI_HAT_ITEM_TYPE);
		expect(tiles.map(({ id }) => id).sort()).toEqual(
			[first.id, second.id].sort()
		);
	});

	test("takes only mini hats, and is never random", async () => {
		const other = await makeStoreItem({
			function: "backbling",
			type: "Backbling",
		});
		const { id } = await giveCopy(player, other._id);
		await expect(equipItem(player, id, 0, PET_1)).rejects.toMatchObject({
			code: "WRONG_SLOT",
		});
		await expect(randomizeSlot(player, 0, PET_1)).rejects.toMatchObject({
			code: "NOT_RANDOM",
		});
	});

	test("a hat comes off, and the copy stays", async () => {
		const { id } = await giveHat();
		await equipItem(player, id, 0, BUILDING_1);
		await unequipSlot(player, 0, BUILDING_1);
		expect(await gameHats()).toEqual({});
		expect(await InventoryItemModel.exists({ _id: id })).not.toBeNull();
	});
});

describe("an Unusual hat", () => {
	test("shows the effect of the very copy that is worn", async () => {
		const item = await makeHat();
		const plain = await giveCopy(player, item._id);
		const unusual = await giveCopy(player, item._id);
		await makeUnusual(unusual.id);
		await equipItem(player, plain.id, 0, PET_1);
		await equipItem(player, unusual.id, 0, BUILDING_1);
		const hats = await gameHats();
		expect(hats.pethat1).not.toHaveProperty("unusual");
		expect(hats.buildinghat1?.unusual).toBe(BURNING.read);
		const shown = await getLoadoutSlot(player.userId, 0, BUILDING_1);
		expect(shown.item?.unusual?.id).toBe(BURNING.id);
	});

	test("comes off in a trade and keeps its effect", async () => {
		const friend = await makePlayer("friend");
		const item = await makeHat();
		const spare = await giveCopy(player, item._id);
		const { id, serial } = await giveCopy(player, item._id);
		await makeUnusual(id);
		await equipItem(player, id, 0, PET_1);
		await equipItem(player, id, 1, BUILDING_1);
		const offer = await sendTrade(player, friend, [id]);
		await acceptOffer(actor(friend), offer);
		// The other copy of the same hat does not take its place.
		expect(await gameHats()).toEqual({});
		expect(await gameHats(player, 1)).toEqual({});
		expect(
			await LoadoutSlotModel.countDocuments({ userId: player.userId })
		).toBe(0);
		expect(await InventoryItemModel.exists({ _id: spare.id })).not.toBeNull();
		const moved = await rowIdOf(serial);
		await equipItem(friend, moved, 0, BUILDING_1);
		expect((await gameHats(friend)).buildinghat1?.unusual).toBe(BURNING.read);
	});
});

test("a hat that is gone or wrapped leaves its slot empty", async () => {
	const item = await makeHat();
	const gone = await giveCopy(player, item._id);
	const wrapped = await giveCopy(player, item._id);
	const kept = await giveCopy(player, item._id);
	await equipItem(player, gone.id, 0, PET_1);
	await equipItem(player, wrapped.id, 0, PET_2);
	await equipItem(player, kept.id, 0, BUILDING_1);
	await InventoryItemModel.deleteOne({ _id: gone.id });
	await InventoryItemModel.updateOne(
		{ _id: wrapped.id },
		{ $set: { wrap: { at: new Date(), by: player.userId } } }
	);
	expect(Object.keys(await gameHats())).toEqual(["buildinghat1"]);
	expect(await pruneLoadout(player.userId, { itemIds: [item._id] })).toBe(2);
	expect(Object.keys(await gameHats())).toEqual(["buildinghat1"]);
});
