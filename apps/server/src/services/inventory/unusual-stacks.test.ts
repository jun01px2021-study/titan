// Unusual copies are stacks of their own (#1724): plain copies and two effects
// of one item are three rows, and what is done to the plain row leaves the
// Unusual copies alone.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/services/inventory/unusual-stacks.test.ts
import { beforeEach, describe, expect, test } from "bun:test";

import { unusualRollEffects } from "@hype/contracts/unusual-effect-list";
import { InventoryItemModel, mongoose } from "@hype/db";

import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import { itemPlaces } from "./item-places";
import { deleteItem, type Owner, sellItem, setFavouriteForItem } from "./items";
import { type ListInventoryInput, listInventory } from "./queries";
import { fitsUnusual, sameStack, stackKey } from "./unusual-stacks";

setupInventoryDatabase();

const TITLE = "Player Title";
const [FIRST, SECOND] = unusualRollEffects(TITLE);
if (!(FIRST && SECOND)) {
	throw new Error("A title needs two effects");
}

let owner: Owner;
let title: Awaited<ReturnType<typeof makeItem>>;
/** The copies' ids: the Unusual ones are older than some plain ones. */
let ids: { first: string[]; plain: string[]; second: string[] };

const give = async (unusual?: number, extra: Record<string, unknown> = {}) => {
	const copy = await InventoryItemModel.create({
		itemId: title._id,
		steamId: owner.steamId,
		userId: owner.userId,
		...(unusual ? { unusual } : {}),
		...extra,
	});
	return String(copy._id);
};

beforeEach(async () => {
	owner = currentOwner();
	title = await makeItem({ price: 100, type: TITLE });
	const first = [await give(FIRST.id)];
	const plain = [await give(), await give()];
	first.push(await give(FIRST.id));
	const second = [await give(SECOND.id)];
	plain.push(await give());
	ids = { first, plain, second };
});

const oidOf = ({ userId }: Owner) =>
	new mongoose.Types.ObjectId(String(userId));

const list = (input: Partial<ListInventoryInput> = {}, viewer = true) =>
	listInventory(
		owner.userId,
		{ limit: 50, mode: "group", order: 1, page: 1, ...input },
		viewer ? { id: String(owner.userId) } : null
	);

const rowsOf = (page: Awaited<ReturnType<typeof list>>) =>
	page.items
		.map((row) => ({
			count: row.count,
			effect: row.unusual?.id ?? null,
			id: row.id,
		}))
		.sort((a, b) => a.id.localeCompare(b.id));

const left = async () =>
	(await InventoryItemModel.find({ userId: owner.userId }).lean())
		.map((row) => String(row._id))
		.sort();

describe("the grouped inventory", () => {
	test("plain copies and two effects of one item are three rows", async () => {
		const page = await list();
		expect(page.total).toBe(3);
		// Each row stands for its own oldest copy.
		expect(rowsOf(page)).toEqual([
			{ count: 2, effect: FIRST.id, id: ids.first[0] as string },
			{ count: 3, effect: null, id: ids.plain[0] as string },
			{ count: 1, effect: SECOND.id, id: ids.second[0] as string },
		]);
	});

	test("the rows are paged like any other", async () => {
		const pages = await Promise.all(
			[1, 2, 3].map((page) => list({ limit: 1, page }))
		);
		const seen = pages.flatMap((page) => page.items.map((row) => row.id));
		expect(new Set(seen).size).toBe(3);
	});

	test("the filter: any effect, none, or one", async () => {
		const effects = async (unusual: string) =>
			rowsOf(await list({ unusual })).map((row) => row.effect);
		expect(await effects("any")).toEqual([FIRST.id, SECOND.id]);
		expect(await effects("none")).toEqual([null]);
		expect(await effects(String(SECOND.id))).toEqual([SECOND.id]);
	});

	test("a stack opens to its own copies", async () => {
		const copies = async (unusual: string) =>
			rowsOf(
				await list({ item: String(title._id), mode: "inspect", unusual })
			).map((row) => row.id);
		expect(await copies("none")).toEqual(ids.plain);
		expect(await copies(String(FIRST.id))).toEqual(ids.first);
		// Without the filter every copy is listed, once.
		const all = await list({ mode: "inspect" });
		expect(all.total).toBe(6);
		expect(rowsOf(all).map((row) => row.id)).toEqual(await left());
	});

	test("the filter's count is what it lists", async () => {
		const grouped = await list({ facets: true });
		expect(grouped.facets?.unusual).toBe(2);
		const single = await list({ facets: true, mode: "inspect" });
		expect(single.facets?.unusual).toBe(3);
		await InventoryItemModel.deleteMany({ unusual: { $gt: 0 } });
		expect((await list({ facets: true })).facets).not.toHaveProperty("unusual");
	});

	test("a present from someone else does not tell its effect", async () => {
		await InventoryItemModel.deleteMany({});
		await give(FIRST.id, {
			wrap: { at: new Date(), by: new mongoose.Types.ObjectId() },
		});
		const pages = await Promise.all(
			[true, false].map((viewer) =>
				list({ facets: true, presents: true }, viewer)
			)
		);
		for (const page of pages) {
			expect(page.items.some((row) => row.unusual)).toBe(false);
			expect(page.facets).not.toHaveProperty("unusual");
		}
		const asked = await Promise.all(
			[true, false].map((viewer) => list({ unusual: "any" }, viewer))
		);
		expect(asked.map((page) => page.total)).toEqual([0, 0]);
		const places = await itemPlaces(String(title._id), oidOf(owner));
		expect(places).not.toHaveProperty("unusual");
	});
});

describe("the plain row leaves the Unusual copies alone", () => {
	const plainRow = async () => {
		const row = (await list()).items.find((item) => !item.unusual);
		if (!row) {
			throw new Error("no plain row");
		}
		return row;
	};

	test("favourite takes one stack", async () => {
		const marked = async () =>
			(await InventoryItemModel.find({ favourite: true }).lean())
				.map((row) => String(row._id))
				.sort();
		const plain = await setFavouriteForItem(owner, title._id, true, null);
		expect(plain.updated).toBe(3);
		expect(await marked()).toEqual(ids.plain);
		expect((await list()).items.filter((row) => row.favourite)).toHaveLength(1);
		await setFavouriteForItem(owner, title._id, false, null);
		await setFavouriteForItem(owner, title._id, true, FIRST.id);
		expect(await marked()).toEqual(ids.first);
		// Without a stack it is every copy of the item, as before.
		await setFavouriteForItem(owner, title._id, true);
		expect(await marked()).toHaveLength(6);
	});

	test("selling and deleting the plain row until it is gone", async () => {
		await sellItem(owner, (await plainRow()).id);
		await deleteItem(owner, (await plainRow()).id);
		await sellItem(owner, (await plainRow()).id);
		expect((await list()).items.every((row) => row.unusual)).toBe(true);
		expect(await left()).toEqual([...ids.first, ...ids.second].sort());
	});
});

test("an item in general says which of your copies are Unusual", async () => {
	const places = await itemPlaces(String(title._id), oidOf(owner));
	expect(places?.owned).toBe(6);
	expect(
		places?.unusual?.map(({ count, effect }) => [effect.id, count])
	).toEqual([
		[FIRST.id, 2],
		[SECOND.id, 1],
	]);
});

test("the shared rule: no effect, null and 0 are the plain stack", () => {
	for (const plain of [undefined, null, 0]) {
		expect(stackKey("item", plain)).toBe("item");
		expect(sameStack(plain)).toEqual({
			shiny: { $ne: true },
			unusual: { $not: { $gt: 0 } },
		});
		expect(fitsUnusual(plain, "none")).toBe(true);
		expect(fitsUnusual(plain, "any")).toBe(false);
	}
	expect(stackKey("item", 13)).toBe("item:13");
	expect(sameStack(13)).toEqual({ shiny: { $ne: true }, unusual: 13 });
	expect(stackKey("item", 13, true)).toBe("item:13:shiny");
	expect(stackKey("item", null, true)).toBe("item:shiny");
	expect(sameStack(null, true)).toEqual({
		shiny: true,
		unusual: { $not: { $gt: 0 } },
	});
	expect(fitsUnusual(13, "13")).toBe(true);
	expect(fitsUnusual(13, "14")).toBe(false);
	expect(fitsUnusual(13, undefined)).toBe(true);
});
