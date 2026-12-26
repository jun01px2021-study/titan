// The plain copies are counted while the marked ones are looked up (#1459):
// the counts must be the same as when the marked ones are left out first.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { UNUSUAL_ROLL_EFFECTS } from "@hype/contracts/unusual-effect-list";
import { InventoryItemModel, mongoose, StoreItemModel } from "@hype/db";

import { testDatabaseUrl } from "../../testing/db";
import { namespaceOf, profileOps } from "../../testing/profiler";
import { invalidateStoreCatalog } from "./catalog-cache";
import { listInventory } from "./queries";

const marked = new mongoose.Types.ObjectId();
const plain = new mongoose.Types.ObjectId();
const EFFECT = UNUSUAL_ROLL_EFFECTS[0]?.id;

let ember: mongoose.Types.ObjectId;
let frost: mongoose.Types.ObjectId;
let plainEmbers: string[] = [];

const list = (userId: mongoose.Types.ObjectId, viewer = false) =>
	listInventory(
		userId,
		{ limit: 50, mode: "group", order: 1, page: 1 },
		viewer ? { id: String(userId) } : null
	);

beforeAll(async () => {
	await mongoose.connect(testDatabaseUrl("inventory_owned_defs"));
	await mongoose.connection.dropDatabase();
	await InventoryItemModel.init();
	const defs = await StoreItemModel.create([
		{ name: "Ember", price: 10, quality: "Epic", type: "Trail" },
		{ name: "Frost", price: 10, quality: "Rare", type: "Trail" },
	]);
	[ember, frost] = defs.map((def) => def._id) as [typeof ember, typeof frost];
	// The oldest Ember is Shiny, so it must not stand for the plain stack.
	const embers = await InventoryItemModel.insertMany([
		{ itemId: ember, shiny: true, userId: marked },
		{ itemId: ember, userId: marked },
		{ itemId: ember, unusual: EFFECT, userId: marked },
		{ itemId: ember, userId: marked },
		{ itemId: ember, userId: marked, wrap: { at: new Date(), by: marked } },
	]);
	plainEmbers = [embers[1], embers[3]].map((copy) => String(copy?._id));
	await InventoryItemModel.insertMany([
		{ itemId: frost, userId: marked },
		{ itemId: frost, userId: marked },
		{ itemId: ember, userId: plain },
		{ itemId: frost, userId: plain },
	]);
	invalidateStoreCatalog();
});

afterAll(async () => {
	await mongoose.connection.dropDatabase();
	await mongoose.disconnect();
});

describe("the plain copies next to marked ones", () => {
	test("the plain stack has its own count and its own oldest copy", async () => {
		const { items } = await list(marked, true);
		const stack = items.find(
			(row) =>
				row.itemId === String(ember) && !(row.shiny || row.unusual || row.wrap)
		);
		expect([stack?.count, stack?.id]).toEqual([2, plainEmbers[0]]);
		expect(items.filter((row) => row.itemId === String(ember))).toHaveLength(4);
	});

	test("items without a marked copy keep their count", async () => {
		const { items } = await list(marked, true);
		const frosts = items.filter((row) => row.itemId === String(frost));
		expect(frosts.map((row) => row.count)).toEqual([2]);
	});

	test("an item of which every copy is marked has no plain row", async () => {
		const shiny = new mongoose.Types.ObjectId();
		await InventoryItemModel.create({
			itemId: ember,
			shiny: true,
			userId: shiny,
		});
		const { items, total } = await list(shiny);
		expect(items.map((row) => [row.count, row.shiny])).toEqual([[1, true]]);
		expect(total).toBe(1);
	});

	test("without marked copies the backpack is counted once", async () => {
		const { ops } = await profileOps(
			async () => {
				await list(plain);
			},
			{ ns: namespaceOf("store_inventory") }
		);
		const counts = ops.filter((op) =>
			JSON.stringify(op.command ?? {}).includes('"firstId"')
		);
		expect(counts).toHaveLength(1);
	});
});
