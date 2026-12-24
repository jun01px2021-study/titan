// items.sell on a copy that cost nothing: a voucher can pay all of it (#202).
import { beforeAll, beforeEach, expect, test } from "bun:test";
import { InventoryItemModel } from "@hype/db";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import { give, joined, profileOf, run, storeItem } from "./items.fixtures";

const A = "76561198000004321";

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["GameLoadoutRoll", "LoadoutSlot"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

test("a copy a voucher made free cannot be sold", async () => {
	const sim = await createSimServer(app);
	await joined(sim, A);
	const hat = await storeItem({ name: "Hat", price: 1000, type: "Passive" });
	const free = await give(A, hat._id);
	const paidPrice = 0;
	await InventoryItemModel.updateOne({ _id: free }, { $set: { paidPrice } });

	expect(await run(sim, "items.sell", A, { inventoryId: free })).toMatchObject({
		code: "NOT_SELLABLE",
		status: "rejected",
	});
	expect((await profileOf(A))?.credits).toBe(0);
	expect(await InventoryItemModel.countDocuments({ _id: free })).toBe(1);
});
