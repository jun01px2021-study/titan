// The inventory's filter for broken weapons (#1599): what it lists and counts.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/services/inventory/copy-filters.test.ts
import { beforeEach, describe, expect, test } from "bun:test";

import { InventoryItemModel, MapEntryModel, mongoose } from "@hype/db";

import { clearCache } from "../stats/cache";
import {
	currentOwner,
	makeItem,
	setupInventoryDatabase,
} from "./inventory.fixtures";
import { type ListInventoryInput, listInventory } from "./queries";

setupInventoryDatabase();

const COAL = "mvm_coaltown";

let gun: Awaited<ReturnType<typeof makeItem>>;
let ids: { broken: string[]; hat: string; working: string };

async function give(
	itemId: mongoose.Types.ObjectId,
	weapon: Record<string, unknown> = {},
	fields: Record<string, unknown> = {}
): Promise<string> {
	const { steamId, userId } = currentOwner();
	const copy = await InventoryItemModel.create({
		itemId,
		steamId,
		userId,
		weapon: {
			attrs: [],
			classType: 6,
			defindex: 15,
			durability: 400,
			entityClass: "tf_weapon_minigun",
			slot: 0,
			source: "robot",
			title: "Heavy's Minigun",
			...weapon,
		},
		...fields,
	});
	return String(copy._id);
}

const BROKE = { brokenAt: new Date(), durability: 0 };

const list = (input: Partial<ListInventoryInput> = {}) => {
	const { userId } = currentOwner();
	return listInventory(
		userId,
		{ facets: true, limit: 50, mode: "inspect", order: 1, page: 1, ...input },
		{ id: String(userId) }
	);
};

const idsOf = ({ items }: Awaited<ReturnType<typeof list>>) =>
	items.map(({ id }) => id).sort();

beforeEach(async () => {
	await MapEntryModel.deleteMany({});
	await MapEntryModel.create({ name: COAL, titleOverride: "Coal Town" });
	clearCache();
	gun = await makeItem({ name: "Heavy's Minigun", type: "Custom Weapon" });
	const bat = await makeItem({ name: "Scout's Bat", type: "Custom Weapon" });
	const hat = await makeItem({ name: "Party Hat", type: "Hat" });
	const { steamId, userId } = currentOwner();
	const plain = await InventoryItemModel.create({
		itemId: hat._id,
		steamId,
		userId,
	});
	ids = {
		broken: [
			await give(gun._id, { ...BROKE, from: { map: COAL } }),
			await give(gun._id, BROKE),
			await give(bat._id, BROKE),
		],
		hat: String(plain._id),
		working: await give(gun._id),
	};
});

describe("the filter for broken weapons", () => {
	test("hides them, lists only them, or leaves the list alone", async () => {
		expect((await list()).total).toBe(5);
		expect(idsOf(await list({ broken: "hide" }))).toEqual(
			[ids.hat, ids.working].sort()
		);
		const only = await list({ broken: "only" });
		expect(idsOf(only)).toEqual([...ids.broken].sort());
		expect(only.items.map(({ wear }) => wear?.name)).toEqual([
			"Broken",
			"Broken",
			"Broken",
		]);
	});

	test("counts them whatever is chosen, with the other filters on", async () => {
		for (const broken of [undefined, "hide", "only"] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: three short reads
			expect((await list({ broken })).facets?.broken).toBe(3);
		}
		expect((await list({ search: "bat" })).facets?.broken).toBe(1);
		expect((await list({ map: "Coal Town" })).facets?.broken).toBe(1);
		expect((await list({ category: "Hat" })).facets?.broken).toBeUndefined();
	});

	test("grouped, the copies of one item are one row", async () => {
		const only = await list({ broken: "only", mode: "group" });
		expect(only.total).toBe(2);
		expect(only.items.map(({ count }) => count).sort()).toEqual([1, 2]);
		expect(only.facets?.broken).toBe(2);
		const hidden = await list({ broken: "hide", mode: "group" });
		expect(hidden.items.map(({ count }) => count)).toEqual([1, 1]);
	});

	test("works together with the map", async () => {
		const map = "Coal Town";
		expect(idsOf(await list({ broken: "only", map }))).toEqual([
			ids.broken[0] ?? "",
		]);
		expect((await list({ broken: "hide", map })).total).toBe(0);
	});

	test("a broken weapon is never tradable", async () => {
		expect(idsOf(await list({ tradable: true }))).toEqual(
			[ids.hat, ids.working].sort()
		);
		expect((await list({ broken: "only", tradable: true })).total).toBe(0);
	});

	test("hiding them leaves a present from someone else in the list", async () => {
		const present = await give(
			gun._id,
			{},
			{ wrap: { at: new Date(), by: new mongoose.Types.ObjectId() } }
		);
		expect(idsOf(await list({ broken: "hide" }))).toContain(present);
		expect(idsOf(await list({ broken: "only" }))).not.toContain(present);
	});
});

test("nothing is counted for a player without broken weapons", async () => {
	await InventoryItemModel.deleteMany({ _id: { $in: ids.broken } });
	expect((await list()).facets).not.toHaveProperty("broken");
});
