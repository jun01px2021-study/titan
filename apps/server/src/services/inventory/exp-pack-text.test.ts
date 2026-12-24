// The EXP packs say once that their levels give no level rewards (#1938).
import { expect, test } from "bun:test";

import { EXP_PACK_NOTE } from "@hype/contracts/exp-pack";
import { StoreItemModel } from "@hype/db";

import { fixExpPackText } from "./exp-pack-text";
import { makeItem, setupInventoryDatabase } from "./inventory.fixtures";

setupInventoryDatabase();

const description = async (id: unknown) =>
	(await StoreItemModel.findById(id, { description: 1 }).lean())?.description;

test("a pack gets the note once; other texts and other items stay", async () => {
	const text = "Many levels.\n \nOn Use: 2,000,000 XP";
	const pack = await makeItem({
		description: text,
		function: "Item_EXPPack2000000",
	});
	const edited = await makeItem({
		description: "Staff text.",
		function: "Item_EXPPack400000",
	});
	const other = await makeItem({ description: text, function: "Item_Other" });
	// As stored: the schema tidies the text it is given.
	const before = await description(pack._id);
	expect(await fixExpPackText()).toBe(1);
	expect(await fixExpPackText()).toBe(0);
	expect(await description(pack._id)).toBe(`${before}\n${EXP_PACK_NOTE}`);
	expect(await description(edited._id)).toBe("Staff text.");
	expect(await description(other._id)).toBe(before);
});
