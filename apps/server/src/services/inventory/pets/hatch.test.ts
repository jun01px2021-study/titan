// Hatching a pet egg (#1608): one egg, one pet, once, whatever is asked at the
// same time; what is refused keeps the egg; and the published odds are the
// numbers of the roll.
//
// Run: bun test src/services/inventory/pets/hatch.test.ts
import { beforeEach, describe, expect, test } from "bun:test";
import { PET_EGG_ITEM_TYPE } from "@hype/contracts/pets";
import { petGrownAt } from "@hype/contracts/pets/age";
import { petOddsResponseSchema } from "@hype/contracts/pets/api-schemas";
import { PET_FOOD_MAX } from "@hype/contracts/pets/care";
import { PET_EGG_POOLS, petEggPool } from "@hype/contracts/pets/egg-pools";
import { PET_EGG_KEYS, petEggFunction } from "@hype/contracts/pets/eggs";
import { PET_GENDERS } from "@hype/contracts/pets/gender";
import { PET_RARITIES, petEffect, petRarity } from "@hype/contracts/pets/genes";
import { EGG_SPECIES } from "@hype/contracts/pets/species";
import { UNUSUAL_PET_CHANCE_PCT } from "@hype/contracts/pets/unusual";
import { UNUSUAL_PET_EFFECTS } from "@hype/contracts/pets/unusual-list";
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

	test("the pet has a gender and is a baby for three days (#2017)", async () => {
		const { id } = await egg();
		const { pet } = await hatchEgg(player, id);
		const [row] = await rows();
		expect(PET_GENDERS).toContain(pet.gender);
		expect(row?.pet?.gender).toBe(pet.gender);
		const grown = petGrownAt(new Date(pet.born));
		expect(row?.pet?.grownAt).toEqual(grown);
		expect(pet.grownAt).toBe(grown.toISOString());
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

	test("a found egg gives a pet of its own pool (#2001)", async () => {
		for (const key of PET_EGG_KEYS) {
			// biome-ignore lint/performance/noAwaitInLoops: one egg after the other
			const item = await makeStoreItem({
				function: petEggFunction(key),
				name: `${key} egg`,
				type: PET_EGG_ITEM_TYPE,
			});
			const { id } = await giveCopy(player, item._id);
			const { pet } = await hatchEgg(player, id);
			const { odds, species } = PET_EGG_POOLS[key];
			expect(species.map((one) => one.id)).toContain(pet.species);
			expect(odds[pet.rarity]).toBeGreaterThan(0);
		}
		expect(await petCount()).toBe(PET_EGG_KEYS.length);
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

describe("an Unusual pet (#1949)", () => {
	const BURNING = { id: 13, name: "Burning Flames" };

	test("keeps its effect on the copy and has no small one", async () => {
		const { id } = await egg();
		const { pet } = await hatchEgg(player, id, () => BURNING.id);
		expect(pet).toMatchObject({ effect: "", unusual: BURNING });
		const [row] = await rows();
		expect(row?.unusual).toBe(BURNING.id);
		expect(row?.pet && petEffect(row.pet.genes)).toBe("");
		// Its rarity and its item are those of its genes, like any other pet's.
		expect(row?.pet && petRarity(row.pet.genes)).toBe(pet.rarity);
	});

	test("most pets are none, and have nothing stored", async () => {
		const { id } = await egg();
		const { pet } = await hatchEgg(player, id, () => undefined);
		expect(pet.unusual).toBeNull();
		const [row] = await rows();
		expect(row?.unusual).toBeUndefined();
	});

	test("is rolled once for an egg that is asked for four times at once", async () => {
		const { id } = await egg();
		const effects = [13, 14, 15, 16];
		await Promise.allSettled(
			effects.map((effect) => hatchEgg(player, id, () => effect))
		);
		const pets = await rows();
		expect(pets).toHaveLength(1);
		expect(effects).toContain(pets[0]?.unusual as number);
		expect(await petCount()).toBe(1);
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
		// Unusual pets are rolled apart from the rarity, from this list (#1949).
		expect(odds.unusual).toEqual({
			chancePct: UNUSUAL_PET_CHANCE_PCT,
			effects: UNUSUAL_PET_EFFECTS.length,
		});
		// Weapon wear waits for #1599: no egg gives it, and none is promised.
		expect(odds.perks).not.toContain("wear");
	});

	test.each([...PET_EGG_KEYS])("of a found egg are its pool: %s", (key) => {
		const fn = petEggFunction(key);
		const { odds, species } = petEggPool(fn);
		const shown = petOdds(fn);
		expect(petOddsResponseSchema.parse(shown)).toEqual(shown);
		expect(shown.rarities.map((r) => r.chancePct)).toEqual(
			PET_RARITIES.map((rarity) => odds[rarity] / 10)
		);
		expect(shown.species.map((s) => s.id)).toEqual(species.map((s) => s.id));
	});
});
