// Usable items that carry a collectable tier (#821): the dry run only reports,
// the apply moves held copies onto the plain item and retires the bad
// definition, an item without a plain twin is left alone, and revert undoes it.
import { describe, expect, test } from "bun:test";
import { InventoryItemModel, type mongoose, StoreItemModel } from "@hype/db";

import {
	fixCollectableUsable,
	revertCollectableFix,
} from "./collectable-usable-fix";
import {
	giveCopy,
	makePlayer,
	makeStoreItem,
	setupHistoryDb,
} from "./history-test-helpers";

setupHistoryDb();

const NUKE = { function: "Item_Nuke", name: "Nuke", type: "Consumable" };

const heldOn = (itemId: mongoose.Types.ObjectId) =>
	InventoryItemModel.countDocuments({ itemId });

describe("collectable usable fix", () => {
	test("dry run reports, apply moves copies to the plain item, revert undoes", async () => {
		const a = await makePlayer("a");
		const b = await makePlayer("b");
		const plain = await makeStoreItem({ ...NUKE, quality: "Rare" });
		const bad = await makeStoreItem({ ...NUKE, quality: "Titanium" });
		const lone = await makeStoreItem({
			function: "Item_Nuke",
			name: "Lone Pass",
			quality: "Holy",
			type: "Consumable",
		});
		const hat = await makeStoreItem({ name: "Hat", quality: "Titanium" });
		await giveCopy(a, bad._id);
		await giveCopy(b, bad._id);
		await giveCopy(a, lone._id);
		await giveCopy(b, hat._id);

		const plan = await fixCollectableUsable(false);
		expect(plan.totals).toEqual({
			defs: 2,
			defsWithCopies: 2,
			fixableCopies: 2,
			owners: 2,
			unfixableCopies: 1,
		});
		expect(plan.written).toBeUndefined();
		const row = plan.rows.find((r) => r.id === String(bad._id));
		expect(row?.baseId).toBe(String(plain._id));
		expect(plan.rows.find((r) => r.id === String(lone._id))?.problem).toBe(
			"no-base"
		);
		expect(await heldOn(bad._id)).toBe(2);

		const done = await fixCollectableUsable(true);
		expect(done.written).toMatchObject({ definitions: 1, inventory: 2 });
		expect(await heldOn(bad._id)).toBe(0);
		expect(await heldOn(plain._id)).toBe(2);
		expect(await heldOn(lone._id)).toBe(1);
		expect(await heldOn(hat._id)).toBe(1);
		const retired = await StoreItemModel.findById(bad._id).lean();
		expect(retired?.retiredAt).toBeTruthy();

		// Safe to run twice: nothing left to move.
		const again = await fixCollectableUsable(true);
		expect(again.totals.fixableCopies).toBe(0);
		expect(again.written).toMatchObject({ definitions: 0, inventory: 0 });

		expect(await revertCollectableFix()).toBeGreaterThan(0);
		expect(await heldOn(bad._id)).toBe(2);
		expect(await heldOn(plain._id)).toBe(0);
		const back = await StoreItemModel.findById(bad._id).lean();
		expect(back?.retiredAt ?? null).toBeNull();
	});
});
