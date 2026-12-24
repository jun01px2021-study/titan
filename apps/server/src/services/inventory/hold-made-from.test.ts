// The hold of a bought copy (#483) goes along with what is made from it: a
// chest, a card set, the mystery bundle and a tool used on another copy. Sets
// are in ../chemistry/bench.test.ts, uses in game in ../game/store.
import { beforeEach, describe, expect, test } from "bun:test";
import { STRANGE_TOOLS } from "@hype/contracts/strange-tools";
import { InventoryItemModel } from "@hype/db";

import { latestHold } from "../market/item-hold";
import { MYSTERY_BUNDLE } from "./catalog";
import { craftSet, openChest } from "./chests";
import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import type { Owner } from "./items";
import { makeStrange } from "./strange";
import { grantItems } from "./testing";
import { applyItem } from "./use";

setupInventoryDatabase();

const HOUR = 3_600_000;
const SOON = new Date(Date.now() + HOUR);
const LATER = new Date(Date.now() + 2 * HOUR);

let owner: Owner;
beforeEach(() => {
	owner = currentOwner();
});

/** One copy of `item` for the owner, on hold until `heldUntil` when given. */
async function give(item: { _id: unknown }, heldUntil?: Date): Promise<string> {
	const [id] = await grantItems(owner, String(item._id));
	if (heldUntil) {
		await InventoryItemModel.updateOne({ _id: id }, { $set: { heldUntil } });
	}
	return String(id);
}

/** The hold of every copy the owner has now. */
const holds = async () =>
	(await InventoryItemModel.find({ userId: owner.userId }).lean()).map(
		(row) => row.heldUntil ?? null
	);

const allAre = (rows: (Date | null)[], end: Date | null) => {
	expect(rows.length).toBeGreaterThan(0);
	expect(rows).toEqual(rows.map(() => end));
};

test("the hold that ends last counts", () => {
	expect(latestHold([{ heldUntil: LATER }, {}, { heldUntil: SOON }])).toEqual(
		LATER
	);
	expect(latestHold([{}, { heldUntil: null }])).toBeUndefined();
	expect(latestHold([])).toBeUndefined();
});

for (const end of [LATER, null]) {
	const of = end ? "a held copy" : "a free copy";

	test(`what comes out of a chest: ${of}`, async () => {
		await makeItem({ price: 100, quality: "Common" });
		await makeItem({ price: 100, quality: "Uncommon" });
		const chest = await makeItem({ function: "Chest", type: "Chest" });
		await openChest(owner, await give(chest, end ?? undefined));
		allAre(await holds(), end);
	});

	test(`what comes out of the mystery bundle: ${of}`, async () => {
		for (const [legacyId] of MYSTERY_BUNDLE) {
			// biome-ignore lint/performance/noAwaitInLoops: setup
			await makeItem({ legacyId });
		}
		const bundle = await makeItem({ function: "Item_Mystery" });
		await applyItem(owner, await give(bundle, end ?? undefined));
		allAre(await holds(), end);
	});
}

describe("a card set", () => {
	test("the rewards have the hold that ends last of its cards", async () => {
		for (const quality of ["Uncommon", "Rare", "Epic", "Legendary"]) {
			// biome-ignore lint/performance/noAwaitInLoops: setup
			await makeItem({ price: 100, quality });
		}
		for (let i = 0; i < 9; i += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: setup
			const card = await makeItem({ legacyId: 3201 + i, type: "Trading Card" });
			await give(card, [SOON, LATER][i]);
		}
		await craftSet(owner, 1);
		allAre(await holds(), LATER);
	});
});

describe("a tool used on another copy", () => {
	/** Uses a tool held until `tool` on a copy held until `copy`. */
	async function use(tool?: Date, copy?: Date) {
		const hat = await give(await makeItem({ type: "Badge" }), copy);
		const strangifier = await makeItem({
			type: STRANGE_TOOLS.strangifier.type,
		});
		await makeStrange({
			itemId: hat,
			toolId: await give(strangifier, tool),
			userId: owner.userId,
		});
		return await holds();
	}

	test("the copy gets the tool's hold, never a shorter one", async () => {
		expect(await use(LATER)).toEqual([LATER]);
	});

	test("the copy keeps its own when that ends later", async () => {
		expect(await use(SOON, LATER)).toEqual([LATER]);
	});

	test("a free tool changes nothing", async () => {
		expect(await use()).toEqual([null]);
	});
});
