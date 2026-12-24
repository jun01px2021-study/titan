/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import { openItemTypes } from "@hype/contracts/workshop-item-types";

import {
	formDecisionOf,
	isMadeInDesigner,
	itemTypeOptions,
} from "./item-type-help";

describe("the item types of the submission form", () => {
	test("every open type has its files and help here, or goes to the designer", () => {
		for (const type of openItemTypes()) {
			const sentHere = formDecisionOf(type) !== null;
			expect([type, isMadeInDesigner(type)]).toEqual([type, !sentHere]);
		}
		expect(formDecisionOf("Trail")?.file?.required).toBe(true);
		expect(formDecisionOf("Badge")?.file).toBeNull();
		expect(isMadeInDesigner("Name Tag")).toBe(true);
		expect(isMadeInDesigner("")).toBe(false);
	});

	test("an older item keeps its own type in the list", () => {
		expect(itemTypeOptions(["Badge", "Trail"], undefined)).toEqual([
			"Badge",
			"Trail",
		]);
		expect(itemTypeOptions(["Badge", "Trail"], "Trail")).toEqual([
			"Badge",
			"Trail",
		]);
		expect(itemTypeOptions(["Badge", "Trail"], "Others")).toEqual([
			"Badge",
			"Trail",
			"Others",
		]);
	});
});
