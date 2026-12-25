/// <reference types="bun" />

/** The pet titles of the shop (#1949): own ids and names, a colour, and none while pets are not public. */
import { beforeEach, describe, expect, test } from "bun:test";
import { PET_EARNED_TITLES } from "@hype/contracts/pets/earned-titles";
import { petTitleText } from "@hype/contracts/pets/title-item";
import { TITLE_FUNCTION_FORMAT } from "@hype/contracts/staff-item-kind-title";
import { canBeUnusual } from "@hype/contracts/unusual-effects";
import { StoreItemModel } from "@hype/db";

import { inShopFilter } from "../commerce/sale-window";
import { setupInventoryDatabase } from "./inventory.fixtures";
import { PET_ITEMS } from "./pet-items";
import { ensurePetTitleItems, PET_TITLE_ITEMS } from "./pet-title-items";

setupInventoryDatabase();

describe("pet titles", () => {
	beforeEach(async () => {
		await StoreItemModel.deleteMany({});
	});

	test("at least 15, each with its own id and words", () => {
		expect(PET_TITLE_ITEMS.length).toBeGreaterThanOrEqual(15);
		const ids = [...PET_ITEMS, ...PET_TITLE_ITEMS].map((i) => i.legacyId);
		expect(new Set(ids).size).toBe(ids.length);
		const words = [
			...PET_TITLE_ITEMS.map(({ name }) => petTitleText(name)),
			...Object.values(PET_EARNED_TITLES).map(({ text }) => text),
		];
		expect(new Set(words).size).toBe(words.length);
		for (const item of PET_TITLE_ITEMS) {
			expect(item.function, item.name).toMatch(TITLE_FUNCTION_FORMAT);
			expect(canBeUnusual(item.type)).toBe(true);
		}
	});

	test("are on sale once pets are public, and are added once", async () => {
		expect(await ensurePetTitleItems(false)).toBe(0);
		expect(await StoreItemModel.countDocuments()).toBe(0);
		expect(await ensurePetTitleItems(true)).toBe(PET_TITLE_ITEMS.length);
		expect(await ensurePetTitleItems(true)).toBe(0);
		expect(await StoreItemModel.countDocuments(inShopFilter())).toBe(
			PET_TITLE_ITEMS.length
		);
	});
});
