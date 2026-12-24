// The catalogue item of a pet species in one rarity (#1608) and the copy data
// that travels with every pet.
//
// Run: bun test src/services/inventory/pets/pet-def.test.ts
import { describe, expect, test } from "bun:test";
import { PET_ITEM_TYPES } from "@hype/contracts/pets";
import type { PetRarity } from "@hype/contracts/pets/genes";
import { petSpecies } from "@hype/contracts/pets/species";
import {
	BANK_COPY_FIELDS,
	InventoryItemModel,
	ITEM_COPY_FIELDS,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { makePlayer, setupHistoryDb } from "../history-test-helpers";
import { grantItems } from "../items";
import { TEST_CAUSE } from "../testing";
import { droppableFilter, isNeverDropped } from "../variants";
import { ensurePetDef, petKey } from "./pet-def";
import { givePet, testPet } from "./testing";

setupHistoryDb();

const make = (id: number, rarity: PetRarity) => {
	const species = petSpecies(id);
	if (!species) {
		throw new Error(`no species ${id}`);
	}
	return withTransaction((session) => ensurePetDef(species, rarity, session));
};

describe("the item of a species and rarity", () => {
	test("is made once, named after the species and never for sale", async () => {
		const first = await make(1, "Epic");
		const again = await make(1, "Epic");
		expect(again._id).toEqual(first._id);
		const item = await StoreItemModel.findById(first._id).lean();
		expect(item).toMatchObject({
			image: "art/pets/items/seal.webp",
			name: "Seal",
			petKey: petKey(1, "Epic"),
			price: 0,
			quality: "Epic",
			type: "Pet",
		});
	});

	test("is another one for another rarity or species", async () => {
		const ids = new Set(
			[
				await make(1, "Epic"),
				await make(1, "Common"),
				await make(5, "Common"),
			].map(({ _id }) => String(_id))
		);
		expect(ids.size).toBe(3);
	});

	test("is one item when several first pets hatch at once", async () => {
		const made = await Promise.all(
			Array.from({ length: 4 }, () => make(7, "Mythic"))
		);
		expect(new Set(made.map(({ _id }) => String(_id))).size).toBe(1);
		expect(
			await StoreItemModel.countDocuments({ petKey: petKey(7, "Mythic") })
		).toBe(1);
	});

	test("never drops, and neither do eggs and food", async () => {
		const { _id } = await make(1, "Common");
		expect(
			await StoreItemModel.exists({ $and: [{ _id }, droppableFilter()] })
		).toBeNull();
		for (const type of PET_ITEM_TYPES) {
			expect(isNeverDropped({ type })).toBe(true);
		}
	});
});

describe("the copy", () => {
	test("keeps what makes it this pet", async () => {
		const player = await makePlayer("holder");
		const { id } = await givePet(player, { name: "Rex", parents: [3, 8] });
		const row = await InventoryItemModel.findById(id).lean();
		expect(row?.pet).toEqual(testPet({ name: "Rex", parents: [3, 8] }));
	});

	test("takes its pet along wherever it goes", () => {
		expect(ITEM_COPY_FIELDS).toContain("pet");
		expect(BANK_COPY_FIELDS).toContain("pet");
	});

	test("is one per pet: never two copies of one grant", async () => {
		const player = await makePlayer("holder");
		const def = await make(1, "Rare");
		await expect(
			grantItems(player, def._id, 2, undefined, {
				cause: TEST_CAUSE,
				pet: testPet(),
			})
		).rejects.toMatchObject({ code: "INVALID_QUANTITY" });
		expect(await InventoryItemModel.countDocuments()).toBe(0);
	});
});
