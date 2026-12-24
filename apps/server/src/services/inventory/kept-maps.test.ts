// The inventory's filter for kept weapons by map (#1652): what it lists and
// counts, and that it tells nobody what is inside a present.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/services/inventory/kept-maps.test.ts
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
const MILL = "mvm_old_mill_b3";
const SERVER = new mongoose.Types.ObjectId();

let ids: { coal: string[]; mill: string; plain: string };
let gun: Awaited<ReturnType<typeof makeItem>>;

async function give(
	itemId: mongoose.Types.ObjectId,
	map: string | null,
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
			entityClass: "tf_weapon_minigun",
			...(map ? { from: { map, serverId: SERVER, serverName: "MvM #1" } } : {}),
			slot: 0,
			source: "giant",
			title: "Giant Minigun",
		},
		...fields,
	});
	return String(copy._id);
}

const list = (input: Partial<ListInventoryInput> = {}, own = true) => {
	const { userId } = currentOwner();
	const viewer = own ? { id: String(userId) } : null;
	return listInventory(
		userId,
		{ facets: true, limit: 50, mode: "inspect", order: 1, page: 1, ...input },
		viewer
	);
};

const idsOf = ({ items }: Awaited<ReturnType<typeof list>>) =>
	items.map(({ id }) => id).sort();

beforeEach(async () => {
	await MapEntryModel.deleteMany({});
	await MapEntryModel.create({ name: COAL, titleOverride: "Coal Town" });
	clearCache();
	gun = await makeItem({ name: "Giant Minigun", type: "Custom Weapon" });
	const bat = await makeItem({ name: "Robot Bat", type: "Custom Weapon" });
	const hat = await makeItem({ name: "Party Hat", type: "Hat" });
	const { steamId, userId } = currentOwner();
	await InventoryItemModel.create({ itemId: hat._id, steamId, userId });
	ids = {
		coal: [
			await give(gun._id, COAL),
			await give(gun._id, COAL),
			await give(bat._id, COAL),
		],
		mill: await give(gun._id, MILL),
		plain: await give(gun._id, null),
	};
});

describe("kept weapons by map", () => {
	test("lists the copies of the map asked for, whatever its case", async () => {
		const coal = await list({ map: "coal town" });
		expect(idsOf(coal)).toEqual([...ids.coal].sort());
		expect(coal.total).toBe(3);
		expect(idsOf(await list({ map: "Old Mill" }))).toEqual([ids.mill]);
		expect((await list()).total).toBe(6);
	});

	test("grouped, an item is one row with its copies of that map", async () => {
		const page = await list({ map: "Coal Town", mode: "group" });
		expect(page.total).toBe(2);
		expect(page.items.map(({ count }) => count).sort()).toEqual([1, 2]);
	});

	test("counts each map's rows, also while one is chosen", async () => {
		const single = [
			{ count: 3, value: "Coal Town" },
			{ count: 1, value: "Old Mill" },
		];
		expect((await list()).facets?.maps).toEqual(single);
		expect((await list({ map: "Old Mill" })).facets?.maps).toEqual(single);
		expect((await list({ mode: "group" })).facets?.maps).toEqual([
			{ count: 2, value: "Coal Town" },
			{ count: 1, value: "Old Mill" },
		]);
		expect((await list({ search: "bat" })).facets?.maps).toEqual([
			{ count: 1, value: "Coal Town" },
		]);
		expect((await list({ category: "Hat" })).facets?.maps).toBeUndefined();
	});

	test("a map without a kept weapon, or a file name, lists nothing", async () => {
		for (const map of ["Big Rock", COAL]) {
			// biome-ignore lint/performance/noAwaitInLoops: two short reads
			expect((await list({ map })).total).toBe(0);
		}
	});

	test("a present from another player does not tell its map", async () => {
		await give(gun._id, "mvm_big_rock", {
			wrap: { at: new Date(), by: new mongoose.Types.ObjectId() },
		});
		const page = await list({ map: "Big Rock" });
		expect(page.total).toBe(0);
		expect(page.facets?.maps?.map(({ value }) => value)).toEqual([
			"Coal Town",
			"Old Mill",
		]);
	});

	test("your own present counts for its map, and only for you", async () => {
		const { userId } = currentOwner();
		await give(gun._id, "mvm_big_rock", {
			wrap: { at: new Date(), by: userId },
		});
		expect((await list({ map: "Big Rock" })).total).toBe(1);
		expect((await list({ map: "Big Rock" }, false)).total).toBe(0);
	});
});
