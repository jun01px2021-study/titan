// The listed Piñata gets the text with its fixed total once (#1770); a text
// staff wrote stays.
import { expect, test } from "bun:test";

import { PINATA_FUNCTION, PINATA_TEXT } from "@hype/contracts/pinata";
import { StoreItemModel } from "@hype/db";

import { makeItem, setupInventoryDatabase } from "./inventory.fixtures";
import { fixPinataText, OLD_PINATA_TEXT } from "./pinata-text";
import { PINATA } from "./released-items";

setupInventoryDatabase();

const description = async (id: unknown) =>
	(await StoreItemModel.findById(id, { description: 1 }).lean())?.description;

test("the listed Piñata gets the new text once; a staff edit stays", async () => {
	const base = { function: PINATA_FUNCTION, type: "Consumable" };
	const old = await makeItem({ ...base, description: OLD_PINATA_TEXT });
	const edited = await makeItem({
		...base,
		description: "Staff text.",
		quality: "Titanium",
	});
	expect(await fixPinataText()).toBe(1);
	expect(await description(old._id)).toBe(PINATA_TEXT);
	expect(PINATA.description).toBe(PINATA_TEXT);
	expect(await description(edited._id)).toBe("Staff text.");
	expect(await fixPinataText()).toBe(0);
});
