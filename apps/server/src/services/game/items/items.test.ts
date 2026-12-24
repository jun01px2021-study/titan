// Items domain suite (ARCHITECTURE.md §14.1 "every domain"): every items.*
// event (applied, rejected paths, duplicate, concurrent and lost-response
// delivery), the inventory/loadout sections (schema, determinism, visibility)
// and the read endpoints.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_items?replicaSet=rs0 \
//      bun test src/services/game/items
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { GameEventModel, LedgerEntryModel, ProfileModel } from "@hype/db";
import {
	InventoryItemDetailSchema,
	InventoryPageSchema,
	InventorySectionSchema,
	ItemDefSchema,
	LOADOUT_SLOTS,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { LOADOUT_SLOT_BY_ID } from "../../inventory";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer, type SimServer } from "../testing/sim";
import { give, joined, run, sectionOf, storeItem } from "./items.fixtures";

const A = "76561198000004321";

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["GameLoadoutRoll", "LoadoutSlot"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

async function get(sim: SimServer, path: string) {
	const res = await sim.request("GET", path);
	const text = await res.text();
	return {
		body: text ? (JSON.parse(text) as Record<string, unknown>) : null,
		status: res.status,
	};
}

/* --------------------------------- contract -------------------------------- */

describe("contract", () => {
	test("every LOADOUT_SLOTS entry maps onto an inventory loadout slot of the same category", () => {
		for (const spec of Object.values(LOADOUT_SLOTS)) {
			expect(LOADOUT_SLOT_BY_ID.get(spec.id)?.category).toBe(spec.category);
		}
		expect(Object.keys(LOADOUT_SLOTS)).toHaveLength(LOADOUT_SLOT_BY_ID.size);
	});
});

/* --------------------------- sections and reads ----------------------------- */

describe("sections and read endpoints", () => {
	test("inventory section: counts, consumables, perks and private visibility", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const spoiler = await storeItem({
			legacyId: 142,
			name: "Spoiler",
			type: "Passive",
		});
		const pot = await storeItem({ name: "Potion", type: "Consumable" });
		await give(A, spoiler._id);
		await give(A, pot._id);
		await give(A, pot._id);
		await ProfileModel.updateOne({ steamId: A }, { $set: { maxSlots: 50 } });

		const snap = await sim.snapshot(A, { sections: ["inventory"] });
		expect(InventorySectionSchema.parse(sectionOf(snap, "inventory"))).toEqual({
			byType: { Consumable: 2, Passive: 1 },
			consumables: { [String(pot.legacyId)]: 2 },
			maxSlots: 50,
			passives: { "142": 1 },
			perks: { spoiler: true },
			hasSteamTradeUrl: false,
			used: 3,
		});
		const again = await sim.snapshot(A, { sections: ["inventory"] });
		expect(again.etag).toBe(snap.etag);

		const elsewhere = await createSimServer(app);
		const hidden = await elsewhere.snapshot(A);
		const hiddenSections = hidden.body?.sections as Record<string, unknown>;
		expect(Object.keys(hiddenSections)).toContain("loadout");
		expect(hiddenSections.inventory).toEqual({ error: "NOT_PRESENT" });
		expect((await get(elsewhere, `/players/${A}/inventory`)).status).toBe(403);
	});

	test("GET inventory: grouped, filtered, paged, equipped flag; detail and item definition", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const dye = await storeItem({
			function: "00FF00",
			name: "#00FF00Green Dye",
			type: "Chat Dye",
		});
		const chest = await storeItem({
			function: "Chest",
			name: "Box",
			price: 200,
			quality: "Common",
			type: "Miscellaneous",
		});
		const d1 = await give(A, dye._id);
		await give(A, dye._id);
		await give(A, chest._id);
		await run(sim, "items.equip", A, { inventoryId: d1 });

		const all = await get(sim, `/players/${A}/inventory`);
		expect(all.status).toBe(200);
		const page = InventoryPageSchema.parse(all.body);
		expect(page.total).toBe(2);
		expect(page.items.map((i) => [i.type, i.count, i.equipped])).toEqual([
			["Chat Dye", 2, true],
			["Miscellaneous", 1, false],
		]);
		expect(page.items[0]?.inventoryId).toBe(d1);

		const chests = InventoryPageSchema.parse(
			(await get(sim, `/players/${A}/inventory?kind=chest`)).body
		);
		expect(chests.items.map((i) => i.name)).toEqual(["Box"]);
		const search = InventoryPageSchema.parse(
			(await get(sim, `/players/${A}/inventory?q=green`)).body
		);
		expect(search.items.map((i) => i.type)).toEqual(["Chat Dye"]);
		const injection = InventoryPageSchema.parse(
			(await get(sim, `/players/${A}/inventory?q=${encodeURIComponent(".*")}`))
				.body
		);
		expect(injection.total).toBe(0);
		const rarity = InventoryPageSchema.parse(
			(await get(sim, `/players/${A}/inventory?rarity=Common`)).body
		);
		expect(rarity.items.map((i) => i.name)).toEqual(["Box"]);
		const byRef = InventoryPageSchema.parse(
			(await get(sim, `/players/${A}/inventory?itemId=${chest.legacyId}`)).body
		);
		expect(byRef.items).toHaveLength(1);
		const paged = InventoryPageSchema.parse(
			(await get(sim, `/players/${A}/inventory?limit=1&page=2`)).body
		);
		expect(paged).toMatchObject({ page: 2, pages: 2, total: 2 });

		const detail = InventoryItemDetailSchema.parse(
			(await get(sim, `/players/${A}/inventory/${d1}`)).body
		);
		expect(detail).toMatchObject({
			count: 2,
			equipSlots: ["chatdye"],
			equippedSlots: ["chatdye"],
			sellable: false,
		});
		expect(
			(await get(sim, `/players/${A}/inventory/0123456789abcdef01234567`))
				.status
		).toBe(404);

		const def = ItemDefSchema.parse(
			(await get(sim, `/items/${chest.legacyId}`)).body
		);
		expect(def).toMatchObject({
			name: "Box",
			priceCents: 200,
			type: "Miscellaneous",
		});
		expect((await get(sim, "/items/99999999")).status).toBe(404);
	});

	test("no GameEvent is left behind by a rejected sell (exactly-once audit)", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const hat = await storeItem({ name: "Hat", price: 1000, type: "Passive" });
		const fav = await give(A, hat._id, { favourite: true });
		const row = sim.emit("items.sell", A, { inventoryId: fav });
		await sim.flush({ duplicate: true });
		const stored = await GameEventModel.find({ seq: row.seq }).lean();
		expect(stored).toHaveLength(1);
		expect(stored[0]?.status).toBe("rejected");
		expect(await LedgerEntryModel.countDocuments({})).toBe(0);
	});
});
