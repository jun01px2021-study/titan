// The listed Mega Hulk gets the text of #1906 once; a text staff wrote stays.
import { expect, test } from "bun:test";

import { StoreItemModel } from "@hype/db";

import { makeItem, setupInventoryDatabase } from "./inventory.fixtures";
import { fixMegaHulkText, OLD_MEGA_HULK_TEXT } from "./mega-hulk-text";
import { MEGA_HULK } from "./titan-items";

setupInventoryDatabase();

const description = async (id: unknown) =>
	(await StoreItemModel.findById(id, { description: 1 }).lean())?.description;

test("the listed Mega Hulk gets the new text once; a staff edit stays", async () => {
	const base = { function: MEGA_HULK.function, type: "Consumable" };
	const old = await makeItem({ ...base, description: OLD_MEGA_HULK_TEXT });
	const edited = await makeItem({
		...base,
		description: "Staff text.",
		quality: "Titanium",
	});
	expect(await fixMegaHulkText()).toBe(1);
	expect(await description(old._id)).toBe(MEGA_HULK.description);
	expect(await description(edited._id)).toBe("Staff text.");
	expect(await fixMegaHulkText()).toBe(0);
});
