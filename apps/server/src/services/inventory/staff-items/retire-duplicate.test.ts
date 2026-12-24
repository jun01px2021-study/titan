/// <reference types="bun" />

/** The dearer of two equal name tags leaves the shop once (#235). */
import { describe, expect, test } from "bun:test";
import { StoreItemChangeModel, StoreItemModel, UserModel } from "@hype/db";

import { setupHistoryDb } from "../history-test-helpers";
import {
	DUPLICATE_ITEM,
	KEPT_ITEM,
	RETIRE_DUPLICATE_REASON,
	retireDuplicateTagOnce,
} from "./retire-duplicate";

setupHistoryDb();

const makeRoot = () =>
	UserModel.create({
		email: "owner@steam.invalid",
		name: "Owner",
		role: "root",
		steamId: "76561198000000235",
	});

const makeTag = (id: string, price: number, colour = "FFFFFF") =>
	StoreItemModel.create({
		_id: id,
		function: colour,
		name: "Name Tag: Chief",
		price,
		quality: "Common",
		type: "Name Tag",
	});

const retiredAt = async (id: string) =>
	(await StoreItemModel.findById(id).lean())?.retiredAt ?? null;

describe("retireDuplicateTagOnce", () => {
	test("retires the dearer tag once; a restore stays", async () => {
		await makeRoot();
		await makeTag(DUPLICATE_ITEM, 3999);
		await makeTag(KEPT_ITEM, 2599);

		expect(await retireDuplicateTagOnce()).toBe(true);
		expect(await retiredAt(DUPLICATE_ITEM)).toBeInstanceOf(Date);
		expect(await retiredAt(KEPT_ITEM)).toBeNull();
		const [change, ...more] = await StoreItemChangeModel.find().lean();
		expect(more).toHaveLength(0);
		expect(change?.action).toBe("retire");
		expect(change?.reason).toBe(RETIRE_DUPLICATE_REASON);

		await StoreItemModel.updateOne(
			{ _id: DUPLICATE_ITEM },
			{ $unset: { retiredAt: 1 } }
		);
		expect(await retireDuplicateTagOnce()).toBeNull();
		expect(await retiredAt(DUPLICATE_ITEM)).toBeNull();
	});

	test("leaves two tags of different colours on sale", async () => {
		await makeRoot();
		await makeTag(DUPLICATE_ITEM, 3999, "FF0000");
		await makeTag(KEPT_ITEM, 2599);

		expect(await retireDuplicateTagOnce()).toBe(false);
		expect(await retiredAt(DUPLICATE_ITEM)).toBeNull();
	});

	test("waits for a staff account", async () => {
		await makeTag(DUPLICATE_ITEM, 3999);
		await makeTag(KEPT_ITEM, 2599);
		expect(await retireDuplicateTagOnce()).toBeNull();

		await makeRoot();
		expect(await retireDuplicateTagOnce()).toBe(true);
	});
});
