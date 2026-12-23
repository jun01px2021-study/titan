// What coinflips, the Super Jackpot and their picker say of each staked copy
// (#1621): its own level and effect, and nothing about the item inside a
// present.
import { beforeEach, describe, expect, test } from "bun:test";
import { PRESENT_NAME } from "@hype/contracts/gift-wrap";
import { InventoryItemModel } from "@hype/db";

import {
	clearCollections,
	makeUser,
	setupTestDb,
	type TestUser,
} from "../casino/test-helpers";
import { searchedStakeableRows } from "../inventory";
import { getCoinflip, getLobby } from "./coinflip-queries";
import { createCoinflip } from "./coinflips";
import { listStakeItems } from "./escrow";
import { depositToJackpot, ensureCurrentRound } from "./jackpot";
import { getCurrentRound, getRoundUpdates } from "./jackpot-queries";
import { clearInventory, makeStakeItems } from "./stake-test-helpers";

setupTestDb("pot-items");
beforeEach(async () => {
	await clearCollections();
	await clearInventory();
});

/** An Unusual copy at level 42 ("Item 0") and a present ("Item 1"). */
async function makeCopies(user: TestUser): Promise<string[]> {
	const ids = await makeStakeItems(user, [700, 300]);
	const wrapper = await makeUser();
	await InventoryItemModel.updateOne(
		{ _id: ids[0] },
		{ $set: { level: 42, unusual: 13 } }
	);
	await InventoryItemModel.updateOne(
		{ _id: ids[1] },
		{ $set: { unusual: 13, wrap: { at: new Date(), by: wrapper.userId } } }
	);
	return ids;
}

/** Both copies of `makeCopies` in `items`, dearest first. */
function expectCopies(items: readonly { itemId?: string }[] | undefined) {
	expect(items).toHaveLength(2);
	expect(items?.[0]).toMatchObject({
		level: 42,
		name: "Item 0",
		unusual: { id: 13 },
	});
	expect(items?.[0]?.itemId).toBeTruthy();
	expect(items?.[1]).toMatchObject({
		itemId: "",
		name: PRESENT_NAME,
		wrap: { self: false },
	});
	expect(items?.[1]).not.toHaveProperty("unusual");
	expect(JSON.stringify(items)).not.toContain("Item 1");
}

describe("staked copies", () => {
	test("coinflip: the lobby and the flip", async () => {
		const host = await makeUser();
		const { number } = await createCoinflip(host, 1, await makeCopies(host));
		expectCopies((await getLobby()).open[0]?.hostItems);
		expectCopies((await getCoinflip(number))?.hostItems);
	});

	test("jackpot: the round and its new deposits", async () => {
		const player = await makeUser();
		const { round } = await ensureCurrentRound();
		await depositToJackpot(player, round, await makeCopies(player));
		const current = await getCurrentRound(null);
		expectCopies(current.round.participants[0]?.items);
		const updates = await getRoundUpdates(round, undefined, null);
		expectCopies(updates?.items.toSorted((a, b) => b.price - a.price));
	});

	test("picker: a search also finds copies older than the newest ones it lists", async () => {
		const player = await makeUser();
		const [old = "", newest = ""] = await makeStakeItems(player, [700, 300]);
		const idsFor = async (search?: string) =>
			(await searchedStakeableRows(player.userId, search, "trade", 1)).map(
				(row) => String(row._id)
			);
		expect(await idsFor()).toEqual([newest]);
		expect(await idsFor("item 0")).toEqual([newest, old]);
	});

	test("picker: a search finds a present by what it shows, not by what is inside", async () => {
		const player = await makeUser();
		const [, present = ""] = await makeCopies(player);
		const all = await listStakeItems(player.id);
		expectCopies(all.toSorted((a, b) => b.price - a.price));
		expect(await listStakeItems(player.id, { search: "Item 1" })).toEqual([]);
		const found = await listStakeItems(player.id, { search: "wrapped" });
		expect(found.map((item) => item.id)).toEqual([present]);
	});
});
