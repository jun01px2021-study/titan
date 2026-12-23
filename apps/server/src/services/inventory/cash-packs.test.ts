// The MvM Cash Pack sizes (#1437): each bigger pack costs more and gives more,
// all are MvM only and refundable, and the pack already in the catalog gets its
// new minimum in the text once, without touching a staff edit.
import { describe, expect, test } from "bun:test";

import { isMvmOnlyItem } from "@hype/contracts/item-modes";
import { StoreItemModel } from "@hype/db";
import { SERVER_SIDE_CONSUMABLES } from "@hype/game-contract";
import {
	BIG_CASH_PACKS,
	fixCashPackText,
	OLD_CASH_PACK_TEXT,
} from "./cash-packs";
import { makeItem, setupInventoryDatabase } from "./inventory.fixtures";
import { MVM_CASH_PACK, RELEASED_ITEMS } from "./released-items";

setupInventoryDatabase();

const description = async (id: unknown) =>
	(await StoreItemModel.findById(id, { description: 1 }).lean())?.description;

describe("MvM Cash Packs (#1437)", () => {
	test("four sizes, each with its quality, price, share and minimum", () => {
		expect(RELEASED_ITEMS.slice(-3)).toEqual(BIG_CASH_PACKS);
		const packs = [MVM_CASH_PACK, ...BIG_CASH_PACKS];
		expect(packs.map((i) => [i.name, i.quality, i.price])).toEqual([
			["MvM Cash Pack", "Uncommon", 2999],
			["Large MvM Cash Pack", "Rare", 6999],
			["Huge MvM Cash Pack", "Epic", 14_999],
			["Jackpot MvM Cash Pack", "Legendary", 34_999],
		]);
		const texts = [
			"a quarter of the cash the previous wave dropped, at least 500 credits",
			"half of the cash the previous wave dropped, at least 3,000 credits",
			"all of the cash the previous wave dropped, at least 10,000 credits",
			"twice the cash the previous wave dropped, at least 30,000 credits",
		];
		for (const [i, pack] of packs.entries()) {
			expect(pack.description).toContain(texts[i] ?? "missing");
		}
	});

	test("MvM only, and given in game so they stay refundable", () => {
		const serverSide: readonly string[] = SERVER_SIDE_CONSUMABLES;
		for (const pack of BIG_CASH_PACKS) {
			expect(isMvmOnlyItem({ function: pack.function })).toBe(true);
			expect(isMvmOnlyItem({ legacyId: pack.legacyId })).toBe(true);
			expect(serverSide).not.toContain(pack.function);
		}
	});

	test("the listed pack gets the new text once; a staff edit stays", async () => {
		const base = { function: "Item_MvMCashPack", type: "Consumable" };
		const old = await makeItem({ ...base, description: OLD_CASH_PACK_TEXT });
		const edited = await makeItem({
			...base,
			description: "Staff text.",
			quality: "Titanium",
		});
		expect(await fixCashPackText()).toBe(1);
		expect(await description(old._id)).toBe(MVM_CASH_PACK.description);
		expect(await description(edited._id)).toBe("Staff text.");
		expect(await fixCashPackText()).toBe(0);
	});
});
