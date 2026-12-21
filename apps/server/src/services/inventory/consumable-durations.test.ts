// Area consumables last 60 seconds (#896): the catalog descriptions of the six
// items say so after one run, nothing else in them or in other items changes,
// and a second run finds nothing.
import { describe, expect, test } from "bun:test";

import { StoreItemModel } from "@hype/db";
import {
	AREA_CONSUMABLE_FUNCTIONS,
	fixAreaConsumableDurations,
	withAreaDuration,
} from "./consumable-durations";
import { makeItem, setupInventoryDatabase } from "./inventory.fixtures";

setupInventoryDatabase();

// In their stored form: the StoreItem setter drops the space of a blank line
// (one line-break rule, #1257).
const GIANT_OLD = "Giant aura.\n\nLasts 10 seconds.";
const GIANT_NEW = "Giant aura.\n\nLasts 60 seconds.";
const HEALS_OLD = "Heals.\n\nWears off after 15 seconds.";
const HEALS_NEW = "Heals.\n\nWears off after 60 seconds.";
const OTHER = "Something else.\n\nLasts 10 seconds.";

const description = async (id: unknown) =>
	(await StoreItemModel.findById(id, { description: 1 }).lean())?.description;

describe("area consumable durations (#896)", () => {
	test("only the duration sentence changes", () => {
		expect(withAreaDuration(GIANT_OLD)).toBe(GIANT_NEW);
		expect(withAreaDuration(HEALS_OLD)).toBe(HEALS_NEW);
		expect(withAreaDuration("No duration here.")).toBe("No duration here.");
	});

	test("the six aoe.sp items", () => {
		expect([...AREA_CONSUMABLE_FUNCTIONS]).toEqual([
			"Item_AbyssBreak",
			"Item_Anomaly",
			"Item_BeastSoul",
			"Item_EternalMidnight",
			"Item_MagicCircle",
			"Item_PandorasCamp",
		]);
	});

	test("rewrites the area items and variants once", async () => {
		const beast = await makeItem({
			description: GIANT_OLD,
			function: "Item_BeastSoul",
			type: "Consumable",
		});
		const titanium = await makeItem({
			description: GIANT_OLD,
			function: "Item_BeastSoul",
			quality: "Titanium",
			type: "Consumable",
		});
		const camp = await makeItem({
			description: HEALS_OLD,
			function: "Item_PandorasCamp",
			type: "Consumable",
		});
		const other = await makeItem({
			description: OTHER,
			function: "Item_Other",
			type: "Consumable",
		});

		expect(await fixAreaConsumableDurations()).toBe(3);
		expect(await description(beast._id)).toBe(GIANT_NEW);
		expect(await description(titanium._id)).toBe(GIANT_NEW);
		expect(await description(camp._id)).toBe(HEALS_NEW);
		expect(await description(other._id)).toBe(OTHER);

		expect(await fixAreaConsumableDurations()).toBe(0);
	});
});
