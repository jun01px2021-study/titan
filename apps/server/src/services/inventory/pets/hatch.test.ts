// Hatching a pet egg (#1608): one egg, one pet, once, whatever is asked at the
// same time; what is refused keeps the egg; and the published odds are the
// numbers of the roll.
//
// Run: bun test src/services/inventory/pets/hatch.test.ts
import { beforeEach, describe, expect, test } from "bun:test";
import { PET_EGG_ITEM_TYPE } from "@hype/contracts/pets";
import { petOddsResponseSchema } from "@hype/contracts/pets/api-schemas";
import { PET_FOOD_MAX } from "@hype/contracts/pets/care";
import { petRarity } from "@hype/contracts/pets/genes";
import { EGG_SPECIES } from "@hype/contracts/pets/species";
import { InventoryItemModel, StoreItemModel } from "@hype/db";

import { buyListing, createListing } from "../../market/listings";
import {
	actor,
	entriesOf,
	eventsOf,
	giveCopy,
	makePlayer,
	makeStoreItem,
	type Oid,
	type Player,
	serialOfRow,
	setupHistoryDb,
} from "../history-test-helpers";
import { hatchEgg } from "./hatch";
import { petOdds } from "./odds";

setupHistoryDb();

let player: Player;
let eggItem: Oid;

beforeEach(async () => {
	player = await makePlayer("breeder");
	const item = await makeStoreItem({
		name: "Pet Egg",
		type: PET_EGG_ITEM_TYPE,
	});
	eggItem = item._id;
});

const egg = () => giveCopy(player, eggItem);

const rows = () =>
	InventoryItemModel.find({ userId: player.userId }).sort({ _id: 1 }).lean();

const petCount = () =>
	InventoryItemModel.countDocuments({
		pet: { $ne: null },
		userId: player.userId,
	});

describe("hatching", () => {
	test("uses the egg up and gives one new pet", async () => {
		const { id, serial } = await egg();
		const { eggId, pet } = await hatchEgg(player, id);
		expect(eggId).toBe(id);

		const [row, ...others] = await rows();
		expect(others).toEqual([]);
		expect(String(row?._id)).toBe(pet.id);
		expect(row?.pet).toMatchObject({
			food: PET_FOOD_MAX,
			generation: 1,
			name: "",
			parents: [],
			species: pet.species,
			xp: 0,
		});
		expect(EGG_SPECIES.map(({ id: of }) => of)).toContain(pet.species);
		expect(pet).toMatchObject({ equipped: false, hunger: "fed", level: 1 });

		// The item is the species in the rarity of its genes.
		const item = await StoreItemModel.findById(row?.itemId).lean();
		expect(item).toMatchObject({ quality: pet.rarity, type: "Pet" });
		expect(row?.pet && petRarity(row.pet.genes)).toBe(pet.rarity);

		// Both histories tell it.
		expect(await eventsOf(serial)).toEqual(["created", "used"]);
		const [born] = await entriesOf(await serialOfRow(pet.id));
		expect(born).toMatchObject({ event: "created", origin: "chest" });
		expect(String(born?.sourceItemId)).toBe(String(eggItem));
	});

	test("an egg hatches once, also when it is asked four times at once", async () => {
		const { id } = await egg();
		const tries = await Promise.allSettled(
			Array.from({ length: 4 }, () => hatchEgg(player, id))
		);
		expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(1);
		for (const refused of tries.filter((t) => t.status === "rejected")) {
			expect(["ITEM_GONE", "ITEM_NOT_FOUND"]).toContain(refused.reason.code);
		}
		expect(await rows()).toHaveLength(1);
		await expect(hatchEgg(player, id)).rejects.toMatchObject({
			code: "ITEM_NOT_FOUND",
		});
		expect(await petCount()).toBe(1);
	});

	test("two eggs are two pets", async () => {
		const first = await egg();
		const second = await egg();
		await Promise.all([
			hatchEgg(player, first.id),
			hatchEgg(player, second.id),
		]);
		expect(await petCount()).toBe(2);
		expect(await rows()).toHaveLength(2);
	});

	test("an egg that is hatched and sold at once is one or the other", async () => {
		const buyer = await makePlayer("buyer", { credits: 100_000 });
		const { id } = await egg();
		const listing = await createListing(actor(player), id, 500);
		await Promise.allSettled([
			hatchEgg(player, id),
			buyListing(actor(buyer), listing.id),
		]);
		const eggs = await InventoryItemModel.countDocuments({ itemId: eggItem });
		const pets = await InventoryItemModel.countDocuments({
			pet: { $ne: null },
		});
		expect(eggs + pets).toBe(1);
	});

	test("the pet keeps the hold of its egg", async () => {
		const { id } = await egg();
		const heldUntil = new Date(Date.now() + 86_400_000);
		await InventoryItemModel.updateOne({ _id: id }, { $set: { heldUntil } });
		await hatchEgg(player, id);
		const [row] = await rows();
		expect(row?.heldUntil).toEqual(heldUntil);
	});

	test("what is no egg, not theirs or wrapped is refused and kept", async () => {
		const hat = await makeStoreItem();
		const worn = await giveCopy(player, hat._id);
		await expect(hatchEgg(player, worn.id)).rejects.toMatchObject({
			code: "NOT_AN_EGG",
		});

		const { id } = await egg();
		const thief = await makePlayer("thief");
		await expect(hatchEgg(thief, id)).rejects.toMatchObject({
			code: "ITEM_NOT_FOUND",
		});

		await InventoryItemModel.updateOne(
			{ _id: id },
			{ $set: { wrap: { at: new Date(), by: thief.userId } } }
		);
		await expect(hatchEgg(player, id)).rejects.toMatchObject({
			code: "ITEM_WRAPPED",
		});

		expect((await rows()).map((row) => String(row._id)).sort()).toEqual(
			[worn.id, id].sort()
		);
		expect(await petCount()).toBe(0);
	});
});

describe("the published odds", () => {
	test("are those of the roll, and add up", () => {
		const odds = petOdds();
		expect(petOddsResponseSchema.parse(odds)).toEqual(odds);
		expect(odds.rarities.map((r) => [r.rarity, r.chancePct])).toEqual([
			["Common", 50],
			["Uncommon", 27],
			["Rare", 14],
			["Epic", 6],
			["Legendary", 2.4],
			["Mythic", 0.6],
		]);
		expect(odds.species.map((s) => s.id)).toEqual(EGG_SPECIES.map((s) => s.id));
		expect(new Set(odds.species.map((s) => s.chancePct)).size).toBe(1);
		// Weapon wear waits for #1599: no egg gives it, and none is promised.
		expect(odds.perks).not.toContain("wear");
	});
});
