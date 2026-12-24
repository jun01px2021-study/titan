// The listed Legend Eggs get their new text once (#1974); a text staff wrote
// stays.
import { expect, test } from "bun:test";

import { StoreItemModel } from "@hype/db";

import { makeItem, setupInventoryDatabase } from "./inventory.fixtures";
import { fixLegendEggTexts, oldLegendEggTexts } from "./legend-egg-text";
import { LEGEND_EGG_ITEMS } from "./released-items";

setupInventoryDatabase();

const description = async (id: unknown) =>
	(await StoreItemModel.findById(id, { description: 1 }).lean())?.description;

test("the listed Legend Eggs get the new text once; a staff edit stays", async () => {
	const [first, second, third] = LEGEND_EGG_ITEMS;
	if (!(first && second && third)) {
		throw new Error("no Legend Eggs");
	}
	const row = (egg: typeof first, text: string) =>
		makeItem({ description: text, function: egg.function, type: "Consumable" });
	const one = await row(first, oldLegendEggTexts("Legend Egg I")[0]);
	const two = await row(second, oldLegendEggTexts("Legend Egg II")[1]);
	const edited = await row(third, "Staff text.");
	expect(await fixLegendEggTexts()).toBe(2);
	expect(await description(one._id)).toBe(first.description);
	expect(await description(two._id)).toBe(second.description);
	expect(await description(edited._id)).toBe("Staff text.");
	expect(await fixLegendEggTexts()).toBe(0);
});
