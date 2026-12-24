// The !pet menu of the game (#1608): `items.pet.feed` and `items.pet.rename`,
// their refusals, what is sent twice, when the loadout is read again, and the
// list `GET players/:id/pets`.
//
// Run: bun test src/services/game/items/pets.test.ts
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { PET_FOOD_ITEM_TYPE } from "@hype/contracts/pets";
import {
	PET_FOODS,
	type PetFoodKey,
	petFoodFunction,
} from "@hype/contracts/pets/care";
import { InventoryItemModel, StoreItemModel } from "@hype/db";
import { PlayerPetsResponse } from "@hype/game-contract";

import type { App } from "../../../app";
import { grantItems } from "../../inventory/items";
import { givePet } from "../../inventory/pets/testing";
import { TEST_CAUSE } from "../../inventory/testing";
import { playerOf, storedPet, wearPet } from "../economy/pet.fixtures";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";

const A = "76561198000004321";
const B = "76561198000000001";

let app: App;
let sim: SimServer;

beforeAll(async () => {
	app = await setupGameTests(["FoundEntry", "LoadoutSlot", "StoreItem"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
	sim = await createSimServer(app);
	sim.connect(A);
	sim.connect(B);
	await sim.flush();
});

async function run(
	type: string,
	steamId: string,
	payload: Record<string, unknown>
) {
	const row = sim.emit(type, steamId, payload);
	const { results } = await sim.flush();
	return results.get(sim.eventId(row.seq));
}

const feed = (copy: string, food: PetFoodKey, steamId = A) =>
	run("items.pet.feed", steamId, { copy, food });

const rename = (copy: string, name: string, steamId = A) =>
	run("items.pet.rename", steamId, { copy, name });

/** Give A `count` of one food; the catalogue item. */
async function giveFood(key: PetFoodKey, count: number) {
	const item = await StoreItemModel.create({
		function: petFoodFunction(key),
		name: PET_FOODS[key].name,
		price: 0,
		quality: "Common",
		type: PET_FOOD_ITEM_TYPE,
	});
	await grantItems(await playerOf(A), item._id, count, undefined, {
		cause: TEST_CAUSE,
	});
	return item._id;
}

const loadoutRev = async () => (await sim.revs([A])).revs[A]?.loadout;

const nameOf = async (id: string) =>
	(await InventoryItemModel.findById(id).lean())?.pet?.name;

describe("items.pet.feed", () => {
	test("uses one food up and answers what the menu shows", async () => {
		const pet = await wearPet(A, { food: 10 });
		await giveFood("fishcake", 2);
		// The favourite of a Seal: 35 and half as much again.
		expect(await feed(pet.id, "fishcake")).toMatchObject({
			result: { favourite: true, food: 63, hunger: "fed", left: 1 },
			status: "applied",
		});
		expect((await storedPet(pet.id)).food).toBe(62.5);
	});

	test("sent twice, it is one meal", async () => {
		const pet = await wearPet(A, { food: 10 });
		const item = await giveFood("bread", 3);
		sim.emit("items.pet.feed", A, { copy: pet.id, food: "bread" });
		await sim.flush({ duplicate: true });
		expect((await storedPet(pet.id)).food).toBe(30);
		expect(await InventoryItemModel.countDocuments({ itemId: item })).toBe(2);
	});

	test("a refusal says why and keeps the food", async () => {
		const pet = await wearPet(A, { food: 100 });
		const item = await giveFood("bread", 1);
		expect(await feed(pet.id, "bread")).toMatchObject({
			code: "PET_FULL",
			status: "rejected",
		});
		expect(await feed(pet.id, "bread", B)).toMatchObject({
			code: "ITEM_NOT_FOUND",
			status: "rejected",
		});
		const hungry = await givePet(await playerOf(A), { food: 10 });
		expect(await feed(hungry.id, "steak")).toMatchObject({
			code: "NOT_OWNED",
			status: "rejected",
		});
		expect(await InventoryItemModel.countDocuments({ itemId: item })).toBe(1);
	});

	test("the loadout is read again when the worn pet is fed again", async () => {
		const pet = await wearPet(A, { food: 40 });
		await giveFood("bread", 2);
		const hungry = await loadoutRev();
		await feed(pet.id, "bread");
		const fed = await loadoutRev();
		expect(fed).not.toBe(hungry);
		// 60 to 80: fed as before, the same perks.
		await feed(pet.id, "bread");
		expect((await storedPet(pet.id)).food).toBe(80);
		expect(await loadoutRev()).toBe(fed);
	});
});

describe("items.pet.rename", () => {
	test("names the worn pet, and the loadout is read again", async () => {
		const pet = await wearPet(A);
		const before = await loadoutRev();
		expect(await rename(pet.id, "  Sir  Barks ")).toMatchObject({
			result: { name: "Sir Barks" },
			status: "applied",
		});
		expect(await nameOf(pet.id)).toBe("Sir Barks");
		expect(await loadoutRev()).not.toBe(before);
		expect(await rename(pet.id, "")).toMatchObject({
			result: { name: "" },
			status: "applied",
		});
	});

	test("a refusal says why and keeps the name", async () => {
		const pet = await wearPet(A, { name: "Rex" });
		expect((await rename(pet.id, "a".repeat(33)))?.code).toBe("INVALID_NAME");
		expect((await rename(pet.id, "kys dog"))?.code).toBe("NAME_NOT_ALLOWED");
		expect((await rename(pet.id, "Mine", B))?.code).toBe("ITEM_NOT_FOUND");
		expect(await nameOf(pet.id)).toBe("Rex");
	});
});

describe("GET players/:id/pets", () => {
	async function list(steamId: string) {
		const res = await sim.request("GET", `/players/${steamId}/pets`);
		expect(res.status).toBe(200);
		const body = await res.json();
		// Exactly the contract: nothing left out and nothing more.
		expect(PlayerPetsResponse.parse(body) as unknown).toEqual(body);
		return PlayerPetsResponse.parse(body);
	}

	test("the worn pet first, then the highest level, and the foods", async () => {
		const player = await playerOf(A);
		const old = await givePet(player, { xp: 3000 });
		const young = await givePet(player, { food: 0, xp: 60 });
		const worn = await wearPet(A, { food: 20, name: "Rex", xp: 0 });
		await giveFood("bread", 2);
		const { foods, pets } = await list(A);
		expect(foods).toEqual([{ count: 2, key: "bread", name: "Bread" }]);
		expect(pets.map((pet) => pet.copy)).toEqual([worn.id, old.id, young.id]);
		expect(pets[0]).toEqual({
			copy: worn.id,
			equipped: true,
			hunger: "hungry",
			level: 1,
			name: "Rex",
			rarity: "Rare",
			species: 1,
		});
		expect(pets[2]).toMatchObject({ equipped: false, hunger: "starving" });
	});

	test("is empty for a player without pets", async () => {
		await wearPet(A);
		expect(await list(B)).toEqual({ foods: [], pets: [] });
	});
});
