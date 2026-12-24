// A pet stays with its owner (#1608) until the pages that move items show what
// a pet is made of and how hungry it is: the server refuses every way to pass
// one on or use it up, and the copy stays where it is.
//
// Run: bun test src/services/inventory/pets/pet-refusals.test.ts
import { beforeEach, describe, expect, test } from "bun:test";
import {
	InventoryItemModel,
	MarketBuyOrderModel,
	mongoose,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { assertGiftContents } from "../../birthday-gifts/rules";
import { craftCopies } from "../../blueprints/inventory";
import { countCopies } from "../../chemistry/copies";
import { loadAllowedTarget } from "../../chemistry/targets";
import { placeBuyOrder } from "../../market/buy-orders";
import { createListing } from "../../market/listings";
import { slotIntoCollection } from "../collection";
import { wrapItem } from "../gift-wrap";
import { ensureGiftWrapItem } from "../gift-wrap-item";
import {
	actor,
	eventsOf,
	makePlayer,
	type Player,
	sendTrade,
	serialOfRow,
	setupHistoryDb,
} from "../history-test-helpers";
import { holdItems } from "../holds";
import { deleteItem, sellItem } from "../items";
import { givePet, type TestPet, testPet } from "./testing";

setupHistoryDb();

type Held = TestPet & { player: Player };

const holder = async (): Promise<Held> => {
	const player = await makePlayer("holder");
	return { ...(await givePet(player, { name: "Rex" })), player };
};

const hold = (refType: string) => (held: Held) =>
	withTransaction((session) =>
		holdItems(
			held.player.userId,
			[held.id],
			{ refId: new mongoose.Types.ObjectId(), refType },
			session
		)
	);

const REFUSED: [string, string, (held: Held) => Promise<unknown>][] = [
	[
		"traded or given in a trade offer",
		"NOT_TRADABLE",
		async ({ id, player }) =>
			sendTrade(player, await makePlayer("friend"), [id]),
	],
	[
		"listed on the Marketplace",
		"NOT_TRADABLE",
		({ id, player }) => createListing(actor(player), id, 500),
	],
	[
		"sold back to the shop",
		"NOT_SELLABLE",
		({ id, player }) => sellItem(player, id),
	],
	[
		"sent as a birthday gift",
		"ITEM_NOT_GIFTABLE",
		({ id, player }) => assertGiftContents(player.userId, { items: [id] }),
	],
	["wrapped", "NOT_WRAPPABLE", ({ id, player }) => wrapItem(player, id)],
	[
		"put in the Collection Book",
		"PET_NOT_COLLECTABLE",
		({ id, player }) => slotIntoCollection(player, id),
	],
	["staked", "NOT_TRADABLE", hold("Coinflip")],
	["put up for auction", "NOT_TRADABLE", hold("Auction")],
	["deleted", "NOT_DELETABLE", ({ id, player }) => deleteItem(player, id)],
];

describe("a pet", () => {
	beforeEach(async () => {
		await ensureGiftWrapItem();
	});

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
