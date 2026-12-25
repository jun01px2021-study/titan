// Badges, medals (#1469) and awarded titles (#2019) can never be deleted or
// sold back: the in-game path of the rules in services/inventory/items.ts
// deleteItem and sellItem, and what the inventory menu is told. The site path is covered in
// routes/inventory/delete.routes.test.ts.
import { beforeAll, beforeEach, expect, test } from "bun:test";

import { InventoryItemModel, ProfileModel, StoreItemModel } from "@hype/db";
import {
	InventoryItemDetailSchema,
	InventoryPageSchema,
} from "@hype/game-contract";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";

const PLAYER = "76561198000004321";

let app: App;

beforeAll(async () => {
	app = await setupGameTests();
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/** The player in game with one copy of the item; `press` is a key of its menu. */
async function holding(fields: {
	isGiftable?: boolean;
	isMarketable?: boolean;
	isTradable?: boolean;
	price?: number;
	titleKey?: string;
	type: string;
}) {
	const sim = await createSimServer(app);
	sim.connect(PLAYER);
	await sim.flush();
	const profile = await ProfileModel.findOne({ steamId: PLAYER }).lean();
	const item = await StoreItemModel.create({
		function: "",
		legacyId: 5001,
		name: `Kept ${fields.type}`,
		price: 0,
		quality: "Rare",
		...fields,
	});
	const row = await InventoryItemModel.create({
		itemId: item._id,
		steamId: PLAYER,
		userId: profile?.userId,
	});
	const inventoryId = String(row._id);
	const read = async (path = "") => {
		const res = await sim.request("GET", `/players/${PLAYER}/inventory${path}`);
		return await res.json();
	};
	return {
		copies: () => InventoryItemModel.countDocuments({ _id: row._id }),
		detail: async () =>
			InventoryItemDetailSchema.parse(await read(`/${inventoryId}`)),
		press: async (key: "delete" | "sell" = "delete") => {
			const event = sim.emit(`items.${key}`, PLAYER, { inventoryId });
			const { results } = await sim.flush();
			return results.get(sim.eventId(event.seq));
		},
		row: async () => InventoryPageSchema.parse(await read()).items[0],
	};
}

test.each([
	{ type: "Badge" },
	{ type: "Medal" },
	{ titleKey: "contributor.5", type: "Player Title" },
	{
		isGiftable: false,
		isMarketable: false,
		isTradable: false,
		type: "Limited Name Tag",
	},
])(
	"items.delete refuses $type and the menu knows before the press",
	async (fields) => {
		const held = await holding(fields);
		expect(await held.row()).toMatchObject({ keepsake: true });
		expect(await held.detail()).toMatchObject({ keepsake: true });
		expect(await held.press()).toMatchObject({
			code: "NOT_DELETABLE",
			status: "rejected",
		});
		expect(await held.copies()).toBe(1);
	}
);

test.each([
	{ type: "Badge" },
	{ type: "Medal" },
	{ titleKey: "contributor.5", type: "Player Title" },
])("items.sell refuses $type, whatever its price is", async (fields) => {
	const held = await holding({ price: 1000, ...fields });
	expect(await held.detail()).toMatchObject({ sellable: false });
	expect(await held.press("sell")).toMatchObject({
		code: "NOT_SELLABLE",
		status: "rejected",
	});
	expect(await held.copies()).toBe(1);
});

test("items.delete deletes a title without a title key (#2019)", async () => {
	const held = await holding({ type: "Player Title" });
	expect(await held.row()).not.toHaveProperty("keepsake");
	expect(await held.detail()).not.toHaveProperty("keepsake");
	expect(await held.press()).toMatchObject({ status: "applied" });
	expect(await held.copies()).toBe(0);
});
