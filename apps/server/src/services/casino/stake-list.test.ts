// What the casino item picker says of each copy (#1621): its own level, effect
// and number, and nothing about the item inside a present.
import { beforeEach, describe, expect, test } from "bun:test";
import { PRESENT_NAME } from "@hype/contracts/gift-wrap";
import { InventoryItemModel } from "@hype/db";

import { stakeableGroups, stakeablePage } from "./stake-list";
import {
	clearCollections,
	makeStakeItems,
	makeUser,
	setupTestDb,
	type TestUser,
} from "./test-helpers";

setupTestDb("stake-list");
beforeEach(clearCollections);

/** `count` copies of one item, oldest first. */
async function makeCopies(user: TestUser, count: number): Promise<string[]> {
	const [first = ""] = await makeStakeItems(user, [500]);
	const row = await InventoryItemModel.findById(first).lean();
	const more = await InventoryItemModel.insertMany(
		Array.from({ length: count - 1 }, () => ({
			itemId: row?.itemId,
			steamId: user.steamId,
			userId: user.userId,
		}))
	);
	return [first, ...more.map((copy) => String(copy._id))];
}

const mark = (id: string | undefined, fields: object) =>
	InventoryItemModel.updateOne({ _id: id }, { $set: fields });

describe("casino item picker", () => {
	test("a page sends each copy's own fields and the item's id", async () => {
		const user = await makeUser();
		const [plain, special] = await makeCopies(user, 2);
		await mark(special, { level: 42, serial: 7, unusual: 13 });
		const { items } = await stakeablePage(user.id, { limit: 10 });
		expect(items.map((item) => item.id)).toEqual([
			special as string,
			plain as string,
		]);
		expect(items[0]).toMatchObject({
			colouredName: "Item 0 #FF0000",
			level: 42,
			name: "Item 0",
			serial: 7,
			unusual: { id: 13 },
		});
		expect(items[0]?.itemId).toBe(items[1]?.itemId as string);
		expect(items[1]).not.toHaveProperty("unusual");
	});

	test("select all: only copies that look the same share a group, each with its number", async () => {
		const user = await makeUser();
		const [a, special, b] = await makeCopies(user, 3);
		await mark(a, { serial: 7 });
		await mark(special, { serial: 8, unusual: 13 });
		const { groups, total } = await stakeableGroups(user.id);
		expect(total).toBe(3);
		expect(groups.map(({ ids, serials }) => ({ ids, serials }))).toEqual([
			{ ids: [b as string, a as string], serials: [null, 7] },
			{ ids: [special as string], serials: [8] },
		]);
		expect(groups[1]?.item.unusual?.id).toBe(13);
	});

	test("a present hides its item from all but the player who wrapped it", async () => {
		const [owner, wrapper] = await Promise.all([makeUser(), makeUser()]);
		const [gift] = await makeStakeItems(owner, [500]);
		await mark(gift, {
			unusual: 13,
			wrap: { at: new Date(), by: wrapper.userId },
		});
		const page = await stakeablePage(owner.id, { limit: 10 });
		expect(page.items[0]).toMatchObject({ itemId: "", name: PRESENT_NAME });
		expect(JSON.stringify(page)).not.toContain("Item 0");
		expect(JSON.stringify(await stakeableGroups(owner.id))).not.toContain(
			"Item 0"
		);

		await mark(gift, { wrap: { at: new Date(), by: owner.userId } });
		const own = await stakeablePage(owner.id, { limit: 10 });
		expect(own.items[0]).toMatchObject({
			name: "Item 0",
			unusual: { id: 13 },
			wrap: { self: true },
		});
	});
});
