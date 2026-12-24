// items.sell, items.delete and items.favourite.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
	InventoryItemModel,
	LedgerEntryModel,
	LoadoutSlotModel,
} from "@hype/db";

import type { App } from "../../../app";
import { clearGameDb, setupGameTests } from "../testing/setup";
import { createSimServer } from "../testing/sim";
import {
	give,
	joined,
	profileOf,
	resultsOf,
	run,
	storeItem,
} from "./items.fixtures";

const A = "76561198000004321";
const B = "76561198000000001";

let app: App;

beforeAll(async () => {
	app = await setupGameTests(["GameLoadoutRoll", "LoadoutSlot"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

/* ----------------------------------- sell ---------------------------------- */

describe("items.sell", () => {
	test("pays 60 % through the reward kernel once under duplicate, concurrent and lost-response delivery", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const item = await storeItem({ name: "Hat", price: 1000, type: "Passive" });
		const inv = await give(A, item._id);

		const row = sim.emit(
			"items.sell",
			A,
			{ inventoryId: inv },
			{ immediate: true }
		);
		const lost = await sim.flush({ dropResponse: true });
		expect(resultsOf(sim, lost.responses, row.seq)[0]?.status).toBe("applied");
		const { responses } = await sim.flush({ concurrent: 3 });
		const statuses = resultsOf(sim, responses, row.seq).map((r) => r?.status);
		expect(statuses.every((s) => s === "duplicate")).toBe(true);
		const [first] = resultsOf(sim, lost.responses, row.seq);
		expect(first?.result).toMatchObject({
			balanceCents: 600,
			inventoryId: inv,
			name: "Hat",
			payoutCents: 600,
		});
		expect(lost.responses[0]?.body?.hot[A]).toMatchObject({
			"wallet.credits": "600",
		});

		const p = await profileOf(A);
		expect(p?.credits).toBe(600);
		const ledger = await LedgerEntryModel.find({ userId: p?.userId }).lean();
		expect(ledger).toHaveLength(1);
		expect(ledger[0]?.refType).toBe("GameEvent");
		expect(ledger[0]?.reason).toBe("game:items.sell");
		expect(await InventoryItemModel.countDocuments({ _id: inv })).toBe(0);
	});

	test("same row sold twice in one batch: the second is rejected and nothing is paid twice", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const item = await storeItem({ name: "Hat", price: 1000, type: "Passive" });
		const inv = await give(A, item._id);
		const one = sim.emit("items.sell", A, { inventoryId: inv });
		const two = sim.emit("items.sell", A, { inventoryId: inv });
		const { results } = await sim.flush();
		expect(results.get(sim.eventId(one.seq))?.status).toBe("applied");
		expect(results.get(sim.eventId(two.seq))).toMatchObject({
			code: "ITEM_NOT_FOUND",
			status: "rejected",
		});
		expect((await profileOf(A))?.credits).toBe(600);
	});

	test("a shop-bought row pays at most 60 % of what was paid and leaves the loadout", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const item = await storeItem({ name: "Hat", price: 1000, type: "Trail" });
		const inv = await give(A, item._id);
		await InventoryItemModel.updateOne(
			{ _id: inv },
			{ $set: { paidPrice: 500 } }
		);
		const userId = (await profileOf(A))?.userId;
		await LoadoutSlotModel.create({
			itemId: item._id,
			preset: 2,
			slot: 16,
			steamId: A,
			userId,
		});
		expect(await run(sim, "items.sell", A, { inventoryId: inv })).toMatchObject(
			{ result: { payoutCents: 300 }, status: "applied" }
		);
		expect((await profileOf(A))?.credits).toBe(300);
		expect(await LoadoutSlotModel.countDocuments({ userId })).toBe(0);
	});

	test("business rules come out as rejected codes and do not block the next event", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A, B);
		const hat = await storeItem({ name: "Hat", price: 1000, type: "Passive" });
		const pricey = await storeItem({
			name: "Gold",
			price: 600_000,
			type: "Passive",
		});
		const gift = await storeItem({
			function: "Item_Gift1",
			name: "Gift",
			price: 500,
			type: "Miscellaneous",
		});
		const fav = await give(A, hat._id, { favourite: true });
		const big = await give(A, pricey._id);
		const g = await give(A, gift._id);
		const other = await give(B, hat._id);
		const plain = await give(A, hat._id);

		expect(await run(sim, "items.sell", A, { inventoryId: fav })).toMatchObject(
			{
				code: "FAVOURITE",
				status: "rejected",
			}
		);
		expect(await run(sim, "items.sell", A, { inventoryId: big })).toMatchObject(
			{
				code: "NOT_SELLABLE",
			}
		);
		expect(await run(sim, "items.sell", A, { inventoryId: g })).toMatchObject({
			code: "NOT_SELLABLE",
		});
		expect(
			await run(sim, "items.sell", A, { inventoryId: other })
		).toMatchObject({
			code: "ITEM_NOT_FOUND",
		});
		expect(
			await run(sim, "items.sell", A, {
				expectedPayoutCents: 500,
				inventoryId: plain,
			})
		).toMatchObject({ code: "PRICE_CHANGED" });
		expect(
			await run(sim, "items.sell", A, {
				expectedPayoutCents: 900_000,
				inventoryId: plain,
			})
		).toMatchObject({ code: "IMPLAUSIBLE", status: "rejected" });
		expect(
			await run(sim, "items.sell", A, {
				expectedPayoutCents: 600,
				inventoryId: plain,
			})
		).toMatchObject({ status: "applied" });
		expect((await profileOf(A))?.credits).toBe(600);
		expect(await InventoryItemModel.countDocuments({ _id: other })).toBe(1);
	});

	test("community servers may not sell (value class)", async () => {
		const sim = await createSimServer(app, { trust: "community" });
		await joined(sim, A);
		const hat = await storeItem({ name: "Hat", price: 1000, type: "Passive" });
		const inv = await give(A, hat._id);
		expect(await run(sim, "items.sell", A, { inventoryId: inv })).toMatchObject(
			{
				code: "FORBIDDEN_TYPE",
				status: "rejected",
			}
		);
	});
});

/* ------------------------------ delete / favourite ------------------------- */

describe("items.delete and items.favourite", () => {
	test("delete removes an unfavourited row once; favourites are protected", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const hat = await storeItem({ name: "Hat", type: "Passive" });
		const inv = await give(A, hat._id);
		const fav = await give(A, hat._id, { favourite: true });

		const row = sim.emit("items.delete", A, { inventoryId: inv });
		const { responses } = await sim.flush({ duplicate: true });
		const [first, second] = resultsOf(sim, responses, row.seq);
		expect(first?.status).toBe("applied");
		expect(second?.status).toBe("duplicate");
		expect(second?.result).toEqual(first?.result as never);
		expect(first?.result).toMatchObject({ inventoryId: inv, name: "Hat" });
		expect(await InventoryItemModel.countDocuments({ _id: inv })).toBe(0);
		expect(
			await run(sim, "items.delete", A, { inventoryId: fav })
		).toMatchObject({
			code: "FAVOURITE",
			status: "rejected",
		});
		expect(
			await run(sim, "items.delete", A, { inventoryId: inv })
		).toMatchObject({
			code: "ITEM_NOT_FOUND",
		});
	});

	test("favourite one row or every copy; concurrent delivery applies once", async () => {
		const sim = await createSimServer(app);
		await joined(sim, A);
		const hat = await storeItem({ name: "Hat", type: "Passive" });
		const one = await give(A, hat._id);
		await give(A, hat._id);
		await give(A, hat._id);

		const row = sim.emit("items.favourite", A, {
			favourite: true,
			inventoryId: one,
		});
		const { responses } = await sim.flush({ concurrent: 3 });
		const statuses = resultsOf(sim, responses, row.seq).map((r) => r?.status);
		expect(statuses.filter((s) => s === "applied")).toHaveLength(1);
		expect(
			await InventoryItemModel.countDocuments({
				favourite: true,
				itemId: hat._id,
			})
		).toBe(1);

		expect(
			await run(sim, "items.favourite", A, {
				allCopies: true,
				favourite: true,
				inventoryId: one,
			})
		).toMatchObject({ result: { favourite: true }, status: "applied" });
		expect(
			await InventoryItemModel.countDocuments({
				favourite: true,
				itemId: hat._id,
			})
		).toBe(3);
		expect(
			await run(sim, "items.favourite", A, {
				favourite: false,
				inventoryId: "0123456789abcdef01234567",
			})
		).toMatchObject({ code: "ITEM_NOT_FOUND", status: "rejected" });
	});
});
