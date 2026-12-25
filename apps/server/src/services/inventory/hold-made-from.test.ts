// The hold of a bought copy (#483) and the shop rule of repeat set crates
// (#2038) go along with what is made from it: a
// chest, a card set, the mystery bundle and a tool used on another copy. Sets
// are in ../chemistry/bench.test.ts, uses in game in ../game/store.
import { beforeEach, describe, expect, test } from "bun:test";
import { STRANGE_TOOLS } from "@hype/contracts/strange-tools";
import { InventoryItemModel } from "@hype/db";

import { latestHold, madeFrom } from "../market/item-hold";
import { MYSTERY_BUNDLE } from "./catalog";
import { craftSet, openChest } from "./chests";
import { craftBatch } from "./craft-batch";
import { poolOf } from "./drop-pool";
import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import { type Owner, sellItem } from "./items";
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

/** Marks a copy as one of a repeat set crate. */
async function giveMarked(item: { _id: unknown }): Promise<string> {
	const id = await give(item);
	await InventoryItemModel.updateOne(
		{ _id: id },
		{ $set: { noResale: true, paidPrice: 0 } }
	);
	return id;
}

/** The copies the owner has now: marked or not, always with the price 0. */
const marks = async () =>
	(await InventoryItemModel.find({ userId: owner.userId }).lean()).map(
		({ noResale, paidPrice }) => {
			if (noResale) {
				expect(paidPrice).toBe(0);
			}
			return Boolean(noResale);
		}
	);

describe("repeat set crates: shop resale rule (#2038)", () => {
	const RARITIES = ["Uncommon", "Rare", "Epic", "Legendary"];

	/** Something for every roll, and `sets` full sets of series 1. */
	async function fullSets(sets: number) {
		for (const quality of RARITIES) {
			// biome-ignore lint/performance/noAwaitInLoops: setup
			await makeItem({ price: 100, quality });
		}
		for (let i = 0; i < 9; i += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: setup
			const card = await makeItem({ legacyId: 3201 + i, type: "Trading Card" });
			await grantItems(owner, String(card._id), sets);
		}
	}

	/** The reward copies the owner has: how many the shop buys and how many not. */
	async function crates() {
		const rows = await InventoryItemModel.find({ userId: owner.userId }).lean();
		const got = rows.filter((row) => !row.legacyId);
		return {
			marked: got.filter((row) => row.noResale).map((row) => String(row._id)),
			plain: got.filter((row) => !row.noResale).map((row) => String(row._id)),
		};
	}

	const REWARD_ROLLS = 10;

	test("one marked source is enough", () => {
		expect(madeFrom([{}, { noResale: true }])).toMatchObject({
			noResale: true,
		});
		expect(madeFrom([{ noResale: null }, {}]).noResale).toBeUndefined();
	});

	test("the first crate is ordinary, the next one has the rule", async () => {
		await fullSets(2);
		await craftSet(owner, 1);
		expect(await marks()).not.toContain(true);
		const before = await InventoryItemModel.countDocuments();
		await craftSet(owner, 1);
		const marked = (await marks()).filter(Boolean).length;
		expect(marked).toBeGreaterThanOrEqual(REWARD_ROLLS);
		// The second craft used up the last nine cards.
		expect(await InventoryItemModel.countDocuments()).toBe(before - 9 + marked);
		const copy = await InventoryItemModel.findOne({ noResale: true }).lean();
		await expect(sellItem(owner, String(copy?._id))).rejects.toMatchObject({
			code: "NOT_SELLABLE",
		});
	});

	test("auto craft: only the first of its crates is ordinary", async () => {
		await fullSets(3);
		await craftBatch(owner, 1);
		const { marked, plain } = await crates();
		expect(plain.length).toBeGreaterThanOrEqual(REWARD_ROLLS);
		expect(marked.length).toBeGreaterThanOrEqual(2 * REWARD_ROLLS);
	});

	test("two crafts at the same moment: one of them is the first", async () => {
		await fullSets(2);
		await Promise.all([craftSet(owner, 1), craftSet(owner, 1)]);
		const { marked, plain } = await crates();
		expect(plain.length).toBeGreaterThanOrEqual(REWARD_ROLLS);
		expect(marked.length).toBeGreaterThanOrEqual(REWARD_ROLLS);
	});

	test("what comes out of a chest keeps it", async () => {
		await makeItem({ price: 100, quality: "Common" });
		await makeItem({ price: 100, quality: "Uncommon" });
		const chest = await makeItem({ function: "Chest", type: "Chest" });
		await openChest(owner, await giveMarked(chest));
		expect(await marks()).toEqual([true]);
	});

	test("what comes out of the mystery bundle keeps it", async () => {
		for (const [legacyId] of MYSTERY_BUNDLE) {
			// biome-ignore lint/performance/noAwaitInLoops: setup
			await makeItem({ legacyId });
		}
		const bundle = await makeItem({ function: "Item_Mystery" });
		await applyItem(owner, await giveMarked(bundle));
		expect(new Set(await marks())).toEqual(new Set([true]));
	});

	test("its drop pool is narrower than an ordinary one", () => {
		const filter = { quality: "Rare" };
		expect(poolOf(filter, {})).toBe(filter);
		expect(poolOf(filter, { noResale: true })).toMatchObject({
			$and: [filter, {}],
		});
	});
});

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
