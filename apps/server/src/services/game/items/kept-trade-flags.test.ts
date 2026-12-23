// The heads and weapons players already own can be traded, listed and given
// (#1718): a dry run only counts, a run changes them once, and no other item.
//
// Run: bun test src/services/game/items/kept-trade-flags.test.ts (test env, see BRIEF)
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";

import { InventoryItemModel, mongoose, StoreItemModel } from "@hype/db";
import {
	KEPT_WEAPON_ITEM_TYPE,
	ROBOT_HEAD_ITEM_TYPE,
} from "@hype/game-contract";

import { clearGameDb, setupGameTests } from "../testing/setup";
import { openKeptItems } from "./kept-trade-flags";

beforeAll(async () => {
	await setupGameTests(["StoreItem"]);
}, 120_000);

beforeEach(async () => {
	await clearGameDb();
});

const OPEN = { isGiftable: true, isMarketable: true, isTradable: true };
// How they were stored before #1718.
const CLOSED = { isGiftable: false, isMarketable: false, isTradable: false };

const define = (type: string) =>
	StoreItemModel.create({
		...CLOSED,
		name: `A ${type}`,
		quality: "Epic",
		type,
	});

const typesOpen = async () =>
	(await StoreItemModel.find(OPEN, { type: 1 }).lean())
		.map((def) => def.type)
		.sort();

describe("openKeptItems", () => {
	test("counts first, then opens heads and weapons, once", async () => {
		const head = await define(ROBOT_HEAD_ITEM_TYPE);
		const weapon = await define(KEPT_WEAPON_ITEM_TYPE);
		await define("Bounty Head");
		const userId = new mongoose.Types.ObjectId();
		await InventoryItemModel.create([
			{ itemId: head._id, userId },
			{ itemId: head._id, userId },
			{ itemId: weapon._id, userId },
		]);
		const found = [
			{ broken: 0, copies: 2, definitions: 1, type: ROBOT_HEAD_ITEM_TYPE },
			{ broken: 0, copies: 1, definitions: 1, type: KEPT_WEAPON_ITEM_TYPE },
		];
		expect(await openKeptItems(false)).toEqual(found);
		expect(await typesOpen()).toEqual([]);
		expect(await openKeptItems(true)).toEqual(found);
		expect(await typesOpen()).toEqual([
			KEPT_WEAPON_ITEM_TYPE,
			ROBOT_HEAD_ITEM_TYPE,
		]);
		expect((await openKeptItems(true)).map((row) => row.definitions)).toEqual([
			0, 0,
		]);
	});
});
