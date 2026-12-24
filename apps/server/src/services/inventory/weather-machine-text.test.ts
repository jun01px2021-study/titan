// The listed Weather Machine says that it has themes too, and that the sky
// picture may only show from the next map (#330); a staff edit stays.
import { describe, expect, test } from "bun:test";

import { StoreItemModel } from "@hype/db";
import { makeItem, setupInventoryDatabase } from "./inventory.fixtures";
import { WEATHER_MACHINE } from "./released-items";
import {
	fixWeatherMachineText,
	OLD_WEATHER_MACHINE_TEXT,
} from "./weather-machine-text";

setupInventoryDatabase();

const description = async (id: unknown) =>
	(await StoreItemModel.findById(id, { description: 1 }).lean())?.description;

describe("Weather Machine text (#330)", () => {
	test("it says before use when the sky picture shows and who comes first", () => {
		expect(WEATHER_MACHINE.description).toContain(
			"its sky picture may only show from the next map"
		);
		expect(WEATHER_MACHINE.description).toContain(
			"An admin's choice comes first."
		);
	});

	test("the listed item gets the new text once; a staff edit stays", async () => {
		const base = { function: "Item_WeatherMachine", type: "Consumable" };
		const old = await makeItem({
			...base,
			description: OLD_WEATHER_MACHINE_TEXT,
		});
		const edited = await makeItem({
			...base,
			description: "Staff text.",
			quality: "Titanium",
		});
		expect(await fixWeatherMachineText()).toBe(1);
		expect(await description(old._id)).toBe(WEATHER_MACHINE.description);
		expect(await description(edited._id)).toBe("Staff text.");
		expect(await fixWeatherMachineText()).toBe(0);
	});
});
