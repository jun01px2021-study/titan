// The target of a dropped set (#1721): the owner count is stored by a job, and
// a drop only reads it, so an opening never waits for a pass over every
// inventory.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	spyOn,
	test,
} from "bun:test";
import {
	InventoryItemModel,
	ITEM_OWNER_COUNT_ID,
	ItemOwnerCountModel,
} from "@hype/db";

import {
	countItemOwners,
	OWNER_COUNT_MAX_AGE_MS,
	rollDropTarget,
} from "./targets";
import {
	connectTestDb,
	disconnectTestDb,
	giveCopies,
	makeItem,
	makeOwner,
	resetTestDb,
} from "./test-helpers";

beforeAll(connectTestDb, 60_000);
afterAll(disconnectTestDb, 60_000);
beforeEach(async () => {
	await resetTestDb();
	await ItemOwnerCountModel.deleteMany({});
});

const stored = () => ItemOwnerCountModel.findById(ITEM_OWNER_COUNT_ID).lean();

describe("owner count", () => {
	test("counts players, not copies", async () => {
		const wide = await makeItem();
		const rare = await makeItem();
		const [a, b] = [await makeOwner(), await makeOwner()];
		await giveCopies(a, wide._id, 3);
		await giveCopies(b, wide._id, 1);
		await giveCopies(a, rare._id, 5);
		expect(await countItemOwners()).toBe(2);
		const owners = new Map(
			(await stored())?.items.map((row) => [String(row.itemId), row.owners])
		);
		expect(owners.get(String(wide._id))).toBe(2);
		expect(owners.get(String(rare._id))).toBe(1);
	});

	test("reads the inventories item by item, never all of them at once", async () => {
		await giveCopies(await makeOwner(), (await makeItem())._id, 1);
		await giveCopies(await makeOwner(), (await makeItem())._id, 1);
		const count = spyOn(InventoryItemModel, "aggregate");
		try {
			expect(await countItemOwners()).toBe(2);
			expect(count).toHaveBeenCalledTimes(2);
			for (const [pipeline] of count.mock.calls) {
				expect(Object.keys(pipeline?.[0] ?? {})).toEqual(["$match"]);
			}
		} finally {
			count.mockRestore();
		}
	});

	test("a stopped count stores nothing", async () => {
		await giveCopies(await makeOwner(), (await makeItem())._id, 1);
		await expect(
			countItemOwners(new Date(), AbortSignal.abort())
		).rejects.toThrow();
		expect(await stored()).toBeNull();
	});

	test("counts again only when the stored count is old", async () => {
		await giveCopies(await makeOwner(), (await makeItem())._id, 1);
		const start = new Date();
		expect(await countItemOwners(start)).toBe(1);
		const soon = new Date(start.getTime() + OWNER_COUNT_MAX_AGE_MS - 1);
		expect(await countItemOwners(soon)).toBeNull();
		const later = new Date(start.getTime() + OWNER_COUNT_MAX_AGE_MS);
		expect(await countItemOwners(later)).toBe(1);
	});

	test("a drop never counts the inventories itself", async () => {
		const target = await makeItem();
		await giveCopies(await makeOwner(), target._id, 1);
		const count = spyOn(InventoryItemModel, "aggregate");
		try {
			// Before the first count and after it.
			await rollDropTarget();
			expect(count).not.toHaveBeenCalled();
			await countItemOwners();
			count.mockClear();
			expect(String((await rollDropTarget())?._id)).toBe(String(target._id));
			expect(count).not.toHaveBeenCalled();
		} finally {
			count.mockRestore();
		}
	});
});
