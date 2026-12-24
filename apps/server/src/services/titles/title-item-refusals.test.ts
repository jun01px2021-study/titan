// A leaderboard title is an item its holder can look at and wear, and nothing
// else (#843): the server refuses every way to pass it on or use it up, and the
// copy stays where it is.
import { beforeEach, describe, expect, test } from "bun:test";
import { TITLE_SLOT_ID } from "@hype/contracts/player-titles";
import { InventoryItemModel, LoadoutSlotModel, mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { assertGiftContents } from "../birthday-gifts/rules";
import { craftCopies } from "../blueprints/inventory";
import { loadAllowedTarget } from "../chemistry/targets";
import { slotIntoCollection } from "../inventory/collection";
import { wrapItem } from "../inventory/gift-wrap";
import { ensureGiftWrapItem } from "../inventory/gift-wrap-item";
import {
	actor,
	eventsOf,
	makePlayer,
	type Player,
	sendTrade,
	setupHistoryDb,
} from "../inventory/history-test-helpers";
import { holdItems } from "../inventory/holds";
import { sellItem } from "../inventory/items";
import { equipItem, unequipSlot } from "../inventory/loadout";
import { createListing } from "../market/listings";
import { ensureGrant, ensureTitleDefinition } from "./grants";

setupHistoryDb();

interface Held {
	id: string;
	itemId: mongoose.Types.ObjectId;
	player: Player;
	serial: number;
}

/** A player who holds the title of `key`. */
async function holderOf(key: string): Promise<Held> {
	const player = await makePlayer("holder");
	const def = await ensureTitleDefinition({
		color: "35D6BE",
		key,
		text: `Test ${key}`,
	});
	const grant = await ensureGrant({
		actorId: player.userId,
		key,
		source: "staff",
		userId: player.userId,
	});
	const row = await InventoryItemModel.findOne({
		userId: player.userId,
	}).lean();
	if (!(row && grant.status === "granted" && grant.serial)) {
		throw new Error(`no copy of ${key}`);
	}
	return { id: String(row._id), itemId: def._id, player, serial: grant.serial };
}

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
		"TITLE_NOT_COLLECTABLE",
		({ id, player }) => slotIntoCollection(player, id),
	],
	[
		"staked, raffled or put in a bundle",
		"NOT_TRADABLE",
		({ id, player }) =>
			withTransaction((session) =>
				holdItems(
					player.userId,
					[id],
					{ refId: new mongoose.Types.ObjectId(), refType: "Coinflip" },
					session
				)
			),
	],
];

describe.each([
	"leaderboard.daily.gift-giver",
	"leaderboard.region.eu",
	"community.map-designer",
])("the item of %s", (key) => {
	beforeEach(async () => {
		await ensureGiftWrapItem();
	});

	test.each(REFUSED)("cannot be %s", async (_way, code, attempt) => {
		const held = await holderOf(key);
		await expect(attempt(held)).rejects.toMatchObject({ code });
		expect(await InventoryItemModel.exists({ _id: held.id })).not.toBeNull();
		expect(await eventsOf(held.serial)).toEqual(["created"]);
	});

	test("cannot be crafted with, by blueprint or in a Chemistry Set", async () => {
		const held = await holderOf(key);
		expect(await craftCopies(held.player.userId)).toEqual([]);
		expect(await loadAllowedTarget(held.itemId)).toBeNull();
	});

	test("is worn only when its holder picks it, and can be taken off", async () => {
		const { id, player } = await holderOf(key);
		const worn = () =>
			LoadoutSlotModel.countDocuments({
				slot: TITLE_SLOT_ID,
				userId: player.userId,
			});
		expect(await worn()).toBe(0);
		await equipItem(player, id, 0, TITLE_SLOT_ID);
		expect(await worn()).toBe(1);
		await unequipSlot(player, 0, TITLE_SLOT_ID);
		expect(await worn()).toBe(0);
	});
});
