// Unusual copies in the lists the game reads (#1724): a row of their own with
// the effect's name, a filter, first in a list to pick from, and equipped apart
// from the plain copies of the same item.
//   cd apps/server && bun src/scripts/test-run.ts bun test --isolate src/services/game/items/unusual-rows.test.ts
import { expect, test } from "bun:test";

import { unusualView } from "@hype/contracts/unusual-effect-list";
import { InventoryItemModel, ProfileModel, StoreItemModel } from "@hype/db";
import {
	InventoryItemDetailSchema,
	InventoryPageSchema,
	LoadoutSectionSchema,
} from "@hype/game-contract";

import { setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";

const A = "76561198000004656";
const BURNING = 13;

/** A player with a plain and an Unusual copy of one title, and a plain badge. */
async function setup() {
	const app = await setupGameTests(["LoadoutSlot"]);
	const sim = await createSimServer(app);
	sim.connect(A);
	await sim.flush();
	const player = await ProfileModel.findOne({ steamId: A }).lean();
	const give = async (
		item: { legacyId: number; name: string; type: string },
		effects: (number | undefined)[]
	) => {
		const { _id: itemId } = await StoreItemModel.create({
			function: "",
			price: 0,
			quality: "Mythical",
			...item,
		});
		const copies = await InventoryItemModel.create(
			effects.map((effect) => ({
				itemId,
				steamId: A,
				unusual: effect,
				userId: player?.userId,
			}))
		);
		return copies.map((copy) => String(copy._id));
	};
	await give({ legacyId: 7701, name: "Fan", type: "Badge" }, [undefined]);
	const [plain = "", unusual = ""] = await give(
		{ legacyId: 7702, name: "Title: Boss", type: "Player Title" },
		[undefined, BURNING]
	);
	const list = async (query = "") => {
		const res = await sim.request("GET", `/players/${A}/inventory${query}`);
		return InventoryPageSchema.parse(await res.json()).items;
	};
	const detail = async (id: string) => {
		const res = await sim.request("GET", `/players/${A}/inventory/${id}`);
		return InventoryItemDetailSchema.parse(await res.json());
	};
	const equip = async (inventoryId: string) => {
		sim.emit("items.equip", A, { inventoryId });
		await sim.flush();
	};
	const title = async () => {
		const snap = await sim.snapshot(A, { sections: ["loadout"] });
		const sections = snap.body?.sections as Record<string, unknown>;
		return LoadoutSectionSchema.parse(sections.loadout).slots.title;
	};
	return { detail, equip, list, plain, title, unusual };
}

test("Unusual copies: their own row, filter and order, equipped apart from the plain ones", async () => {
	const { detail, equip, list, plain, title, unusual } = await setup();
	const effect = unusualView(BURNING)?.name;
	const ids = async (query?: string) =>
		(await list(query)).map((row) => row.inventoryId);
	const worn = async () =>
		(await list()).flatMap((row) => (row.equipped ? [row.inventoryId] : []));

	// Plain first by default, Unusual first in a list to pick from.
	expect(await ids("?type=Player%20Title")).toEqual([plain, unusual]);
	expect(await ids("?type=Player%20Title&order=unusual")).toEqual([
		unusual,
		plain,
	]);
	expect((await ids("?order=unusual"))[0]).toBe(unusual);
	const only = await list("?kind=unusual");
	expect(only).toHaveLength(1);
	expect(only[0]).toMatchObject({
		inventoryId: unusual,
		name: `Unusual Title: Boss (${effect})`,
		unusual: effect,
	});
	expect((await list())[1]).not.toHaveProperty("unusual");

	await equip(plain);
	expect(await worn()).toEqual([plain]);
	expect((await detail(plain)).equippedSlots).toEqual(["title"]);
	expect(await title()).not.toHaveProperty("unusualName");
	// The plain copy is worn: the Unusual one can still be equipped.
	expect(await detail(unusual)).toMatchObject({
		equippedSlots: [],
		equipSlots: ["title"],
		name: `Unusual Title: Boss (${effect})`,
		unusual: effect,
	});

	await equip(unusual);
	expect(await worn()).toEqual([unusual]);
	expect((await detail(plain)).equippedSlots).toEqual([]);
	expect((await detail(unusual)).equippedSlots).toEqual(["title"]);
	expect(await title()).toMatchObject({
		name: "Title: Boss",
		unusualName: effect,
	});
}, 120_000);
