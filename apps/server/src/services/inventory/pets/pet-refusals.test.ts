// What can never be done with a pet (#1608): use it up, or ask for one by its
// item, because no two are the same. The copy stays where it is. How one
// changes hands is in ./pet-moves.test.ts.
//
// Run: bun test src/services/inventory/pets/pet-refusals.test.ts
import { describe, expect, test } from "bun:test";
import {
	InventoryItemModel,
	MarketBuyOrderModel,
	MarketListingModel,
	StoreItemModel,
} from "@hype/db";

import { craftCopies } from "../../blueprints/inventory";
import { countCopies } from "../../chemistry/copies";
import { loadAllowedTarget } from "../../chemistry/targets";
import { assertGivable } from "../../item-rewards/own";
import { placeBuyOrder } from "../../market/buy-orders";
import { createListing } from "../../market/listings";
import { slotIntoCollection } from "../collection";
import {
	actor,
	eventsOf,
	giveCopy,
	makePlayer,
	makeStoreItem,
	type Player,
	serialOfRow,
	setupHistoryDb,
} from "../history-test-helpers";
import { deleteItem, sellItem } from "../items";
import { givePet, type TestPet, testPet } from "./testing";

setupHistoryDb();

type Held = TestPet & { player: Player };

const holder = async (): Promise<Held> => {
	const player = await makePlayer("holder");
	return { ...(await givePet(player, { name: "Rex" })), player };
};

const REFUSED: [string, string, (held: Held) => Promise<unknown>][] = [
	[
		"sold back to the shop",
		"NOT_SELLABLE",
		({ id, player }) => sellItem(player, id),
	],
	[
		"put in the Collection Book",
		"PET_NOT_COLLECTABLE",
		({ id, player }) => slotIntoCollection(player, id),
	],
	["deleted", "NOT_DELETABLE", ({ id, player }) => deleteItem(player, id)],
];

describe("a pet", () => {
	test.each(REFUSED)("cannot be %s", async (_way, code, attempt) => {
		const held = await holder();
		const serial = await serialOfRow(held.id);
		await expect(attempt(held)).rejects.toMatchObject({ code });
		const copy = await InventoryItemModel.findById(held.id).lean();
		expect(copy).toMatchObject({
			pet: testPet({ name: "Rex" }),
			userId: held.player.userId,
		});
		expect(await eventsOf(serial)).toEqual(["created"]);
	});

	test("cannot be asked for in a buy order", async () => {
		const { itemId } = await holder();
		const buyer = await makePlayer("buyer", { credits: 100_000 });
		await expect(
			placeBuyOrder(actor(buyer), { itemId, priceCents: 500, quantity: 1 })
		).rejects.toMatchObject({ code: "NOT_TRADABLE" });
		expect(await MarketBuyOrderModel.countDocuments()).toBe(0);
	});

	test("cannot be asked for as the price of a listing", async () => {
		const { itemId, player } = await holder();
		const hat = await makeStoreItem();
		const { id } = await giveCopy(player, hat._id);
		await expect(
			createListing(actor(player), id, 0, [
				{ itemId: String(itemId), quantity: 1 },
			])
		).rejects.toMatchObject({ code: "NOT_TRADABLE" });
		expect(await MarketListingModel.countDocuments()).toBe(0);
	});

	test("cannot be promised as a reward by its item", async () => {
		const { itemId } = await holder();
		await expect(assertGivable([String(itemId)])).rejects.toMatchObject({
			code: "REWARD_ITEM_NOT_TRADABLE",
		});
	});

	test("is never crafted with, by blueprint or in a Chemistry Set", async () => {
		const { itemId, player } = await holder();
		expect(await craftCopies(player.userId)).toEqual([]);
		expect(await loadAllowedTarget(itemId)).toBeNull();
		// Not even when a set asks for its item: the copy is not counted.
		expect(await countCopies(player, itemId)).toEqual({
			eligible: 0,
			protectedCopies: 0,
		});
	});

	test.each(["Pet Egg", "Pet Food"])(
		"%s is no Chemistry Set target either",
		async (type) => {
			const item = await StoreItemModel.create({
				name: type,
				quality: "Common",
				type,
			});
			expect(await loadAllowedTarget(item._id)).toBeNull();
		}
	);
});
