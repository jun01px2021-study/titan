/// <reference types="bun" />

/** The Pet Egg and the pet foods (#1608): own ids, prices that follow the fill, a picture each. */
import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
	PET_FAVOURITE_BONUS,
	PET_FOOD_KEYS,
	PET_FOOD_MAX,
	PET_FOODS,
	petFoodOf,
} from "@hype/contracts/pets/care";
import {
	PET_EGG_KEYS,
	PET_EGG_RARITY,
	petEggOf,
} from "@hype/contracts/pets/eggs";
import { itemKindOf } from "@hype/contracts/staff-item-kinds";
import { mongoose, StoreItemModel } from "@hype/db";

import { inShopFilter } from "../commerce/sale-window";
import { EMOTE_ITEMS } from "./emote-items";
import { setupInventoryDatabase } from "./inventory.fixtures";
import {
	ensurePetItems,
	FOUND_EGGS,
	PET_EGG_ID,
	PET_FOOD_POINT_PRICE,
	PET_ITEMS,
	PET_ITEMS_ON_SALE_ID,
	putPetItemsOnSaleOnce,
	releasePetItems,
} from "./pet-items";

/** What play earns at the base rate: 1 gem per 3 active minutes, $0.30 a gem. */
const CREDIT_CENTS_PER_HOUR = 600;
const PUBLIC = join(import.meta.dir, "../../../../../apps/web/public");
const eggs = PET_ITEMS.filter((item) => item.type === "Pet Egg");
const foods = PET_ITEMS.filter((item) => item.type === "Pet Food");
const ALL = [...PET_ITEMS, ...FOUND_EGGS];
const onSale = () => StoreItemModel.countDocuments(inShopFilter());

setupInventoryDatabase();

describe("pet items", () => {
	test("one egg and every food, never a pet", () => {
		expect(eggs.map((egg) => egg.legacyId)).toEqual([PET_EGG_ID]);
		expect(foods.map((item) => petFoodOf(item.function))).toEqual([
			...PET_FOOD_KEYS,
		]);
		expect(PET_ITEMS).toHaveLength(eggs.length + foods.length);
	});

	test("each has its own id, name, function and picture", () => {
		for (const key of ["legacyId", "name", "function", "image"] as const) {
			expect(new Set(ALL.map((i) => i[key])).size, key).toBe(ALL.length);
		}
		const taken = new Set(EMOTE_ITEMS.map((item) => item.legacyId));
		for (const item of ALL) {
			expect(taken.has(item.legacyId)).toBe(false);
			expect(existsSync(join(PUBLIC, item.image)), item.image).toBe(true);
		}
	});

	test("the Item Editor knows them", () => {
		for (const item of foods) {
			expect(itemKindOf(item.type, item.function)).toBe("petFood");
		}
		for (const item of [...eggs, ...FOUND_EGGS]) {
			expect(itemKindOf(item.type, item.function)).toBe("petEgg");
		}
	});

	test("a found egg of each rarity, in the quality it is named after", () => {
		expect(FOUND_EGGS.map((egg) => petEggOf(egg.function))).toEqual([
			...PET_EGG_KEYS,
		]);
		for (const [at, key] of PET_EGG_KEYS.entries()) {
			const rarity = PET_EGG_RARITY[key];
			expect(FOUND_EGGS[at]).toMatchObject({
				name: `${rarity} Pet Egg`,
				quality: rarity,
			});
		}
	});

	test("found eggs can drop and are in no shop", async () => {
		await StoreItemModel.deleteMany({});
		await releasePetItems();
		const found = { legacyId: { $in: FOUND_EGGS.map((egg) => egg.legacyId) } };
		expect(
			await StoreItemModel.countDocuments({ ...found, retiredAt: null })
		).toBe(FOUND_EGGS.length);
		expect(
			await StoreItemModel.countDocuments({
				$and: [found, inShopFilter(), { price: { $gt: 0 } }],
			})
		).toBe(0);
	});

	test("a food costs what it fills, and says so", () => {
		for (const [at, key] of PET_FOOD_KEYS.entries()) {
			const { fill, name } = PET_FOODS[key];
			expect(foods[at]).toMatchObject({
				name,
				price: fill * PET_FOOD_POINT_PRICE,
			});
			expect(foods[at]?.description).toContain(
				`fills ${fill} of ${PET_FOOD_MAX}`
			);
		}
		// The descriptions say "half as much again".
		expect(PET_FAVOURITE_BONUS).toBe(50);
	});

	test("a full pet, 8 hours of play, costs less than one hour earns", () => {
		const full = PET_FOOD_MAX * PET_FOOD_POINT_PRICE;
		expect(full).toBeLessThan(CREDIT_CENTS_PER_HOUR);
	});

	test("the release puts all of them on sale once; what staff retire later stays retired", async () => {
		await StoreItemModel.deleteMany({});
		await mongoose.connection
			.collection<{ _id: string }>("data_migrations")
			.deleteOne({ _id: PET_ITEMS_ON_SALE_ID });
		await ensurePetItems();
		await StoreItemModel.create({
			legacyId: 1,
			name: "Old Hat",
			price: 100,
			quality: "Rare",
			retiredAt: new Date(),
			type: "Trail",
		});
		expect(await putPetItemsOnSaleOnce(false)).toBe(0);
		expect(await onSale()).toBe(0);
		expect(await putPetItemsOnSaleOnce(true)).toBe(PET_ITEMS.length);
		expect(await onSale()).toBe(PET_ITEMS.length);
		await StoreItemModel.updateOne(
			{ legacyId: PET_EGG_ID },
			{ $set: { retiredAt: new Date() } }
		);
		expect(await ensurePetItems()).toBe(0);
		expect(await putPetItemsOnSaleOnce(true)).toBe(0);
		expect(await onSale()).toBe(PET_ITEMS.length - 1);
	});

	test("nothing is sold before staff restore it, and then it stays on sale", async () => {
		await StoreItemModel.deleteMany({});
		expect(await ensurePetItems()).toBe(PET_ITEMS.length);
		expect(await onSale()).toBe(0);
		await StoreItemModel.updateMany({}, { $set: { retiredAt: null } });
		expect(await onSale()).toBe(PET_ITEMS.length);
		expect(await ensurePetItems()).toBe(0);
		expect(await onSale()).toBe(PET_ITEMS.length);
	});

	test("they are added once", async () => {
		await StoreItemModel.deleteMany({});
		expect(await ensurePetItems(PET_ITEMS)).toBe(PET_ITEMS.length);
		expect(await ensurePetItems(PET_ITEMS)).toBe(0);
	});
});
